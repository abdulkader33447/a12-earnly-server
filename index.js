const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const { v4: uuidv4 } = require("uuid");

const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

//middleware
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.im0knfe.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    const db = client.db("earnlyDB");
    const usersCollection = db.collection("users");
    const tasksCollection = db.collection("tasks");
    const paymentsCollection = db.collection("payments");
    const submissionsCollection = db.collection("submissions");
    const withdrawalsCollection = db.collection("withdraws");

    //create user
    app.post("/users", async (req, res) => {
      try {
        const { displayName, email, photoURL, category } = req.body;
        const userExists = await usersCollection.findOne({ email });
        // console.log("user exist", userExists);

        const categoryLower = category?.toLowerCase();

        let coins = 0;
        if (categoryLower === "worker") {
          coins = 10;
        } else if (categoryLower === "buyer") {
          coins = 50;
        }

        const time = new Date();
        const readableTime = time.toLocaleString("en-us", {
          timeZone: "Asia/Dhaka",
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });

        const user = {
          displayName,
          email,
          photoURL,
          category,
          coins,
          createdAt: readableTime,
          lastLogin: readableTime,
        };

        // if (userExists) {
        //   await usersCollection.updateOne(
        //     { email },
        //     { $set: { lastLogin: readableTime } }
        //   );

        //   return res
        //     .status(200)
        //     .send({ message: "User already exists", insert: false });
        // }

        if (userExists) {
          await usersCollection.updateOne(
            { email },
            {
              $set: {
                lastLogin: readableTime,
                displayName,
                photoURL,
                category, // optional: যদি ইউজার category change করতে পারে
              },
            }
          );
          return res
            .status(200)
            .send({ message: "User already exists", insert: false });
        }

        const result = await usersCollection.insertOne(user);
        res.send(result);
      } catch (err) {
        console.error("User creation failed:", err);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //checking, user already exist or not = google login//
    app.get("/users/check/:email", async (req, res) => {
      try {
        const email = req.params.email;

        if (!email) {
          return res.status(400).send({ message: "email is required" });
        }

        const user = await usersCollection.findOne({ email });

        if (user) {
          res.send({
            exists: true,
            category: user.category || null,
          });
        } else {
          res.send({ exists: false });
        }
      } catch (error) {
        console.error("check user by email failed:", error);
        res.status(500).send({ message: "internal server error" });
      }
    });

    //get all of users for manage user
    app.get("/users/for/manage/users", async (req, res) => {
      try {
        const users = await usersCollection.find().toArray();

        res.send({ success: true, users });
      } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).send({ success: false, message: "Server Error" });
      }
    });

    //get user based on email
    app.get("/users", async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send({ message: "email query is required" });
      }

      try {
        const user = await usersCollection.findOne({ email });
        // console.log("get user", user);

        if (!user) {
          return res.status(404).send({ message: "user not found" });
        }
        // { category: user.category || "user" }
        res.send(user);
      } catch (error) {
        console.error("error fetching user category:", error);
        res.status(500).send({ message: "server error" });
      }
    });

    //update user role
    app.patch("/user/update/:id", async (req, res) => {
      const id = req.params.id;
      const { category } = req.body;

      if (!category) {
        return res.status(400).send({ message: "Category is required" });
      }

      const updateDoc = {
        $set: { category },
      };

      try {
        const result = await usersCollection.updateOne(
          { _id: new ObjectId(id) },
          updateDoc
        );

        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Update failed", err: error });
      }
    });

    //delete user
    app.delete("/user/delete/:id", async (req, res) => {
      const id = req.params.id;

      try {
        const result = await usersCollection.deleteOne({
          _id: new ObjectId(id),
        });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Error deleting user", error });
      }
    });

    //get all users for admin from usersCollection
    app.get("/users/for/admin", async (req, res) => {
      try {
        const users = await usersCollection.find().toArray();

        const totalWorker = users.filter((user) => user.category === "worker");
        const totalBuyer = users.filter((user) => user.category === "buyer");
        const totalCoin = users.reduce(
          (sum, user) => sum + (user.coins || 0),
          0
        );

        res.send({
          totalWorker: totalWorker.length,
          totalBuyer: totalBuyer.length,
          totalCoin: totalCoin,
        });
      } catch (error) {
        console.error("Failed to fetch users:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //get api for admin from paymentsCollection
    app.get("/payments", async (req, res) => {
      try {
        const payments = await paymentsCollection.find().toArray();
        res.send(payments);
      } catch (error) {
        console.error("Failed to fetch payment", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //get best worker
    app.get("/best-workers", async (req, res) => {
      try {
        const topWorkers = await usersCollection
          .find({ category: "worker" })
          .sort({ coins: -1 })
          .limit(6)
          .project({
            displayName: 1,
            photoURL: 1,
            coins: 1,
          })
          .toArray();

        res.send(topWorkers);
      } catch (error) {
        console.error("Error fetching top workers:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //update user coins when withdraw
    // app.patch("/",async(req,res)=>{

    // })

    // update last login
    app.patch("/users/lastLogin", async (req, res) => {
      try {
        const email = req.query.email;
        const { lastLogin } = req.body;

        if (!email || !lastLogin) {
          return res
            .status(400)
            .send({ message: "email & lastLogin required" });
        }

        const result = await usersCollection.updateOne(
          { email },
          { $set: { lastLogin } }
        );

        if (result.modifiedCount > 0) {
          res.send({ message: "Last login updated", success: true });
        } else {
          res.status(404).send({ message: "User not found" });
        }
      } catch (error) {
        console.error("Error updating last login:", error);
        res.status(500).send({ message: "Internal server error" });
      }
    });

    //task post api
    app.post("/tasks", async (req, res) => {
      try {
        const task = req.body;

        if (!task?.email || !task?.title) {
          return res.status(400).send({ message: "Missing required fields" });
        }

        const result = await tasksCollection.insertOne(task);
        res.status(201).send(result);
      } catch (error) {
        console.error("Error creating task:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //task object getting api

    // app.get("/available/tasks", async (req, res) => {
    //   const { id } = req.params;

    //   if (!ObjectId.isValid(id)) {
    //     return res
    //       .status(400)
    //       .send({ success: false, message: "Invalid task ID" });
    //   }

    //   try {
    //     const task = await tasksCollection.findOne({ _id: new ObjectId(id) });

    //     if (!task) {
    //       return res
    //         .status(404)
    //         .send({ success: false, message: "Task not found" });
    //     }

    //     task.required_workers = parseInt(task.required_workers) || 0;
    //     task.payable_amount = parseFloat(task.payable_amount) || 0;
    //     task.total_cost = parseFloat(task.total_cost) || 0;

    //     res.send({ success: true, task });
    //   } catch (error) {
    //     console.error("Error getting task by ID:", error);
    //     res.status(500).send({ success: false, message: "Server Error" });
    //   }
    // });

    //task object getting api
    app.get("/available/tasks", async (req, res) => {
      try {
        const tasks = await tasksCollection
          .find({ required_workers: { $gt: 0 }, status: "pending" })
          .sort({ createdAt: -1 })
          .toArray();

        res.send({ success: true, tasks });
      } catch (error) {
        console.error("Error fetching available tasks:", error);
        res.status(500).send({ success: false, message: "Server Error" });
      }
    });

    //specific task getting api
    app.get("/tasks/:id", async (req, res) => {
      const { id } = req.params;
      if (!ObjectId.isValid(id)) {
        return res.status(400).send({ success: false, message: "Invalid ID" });
      }

      const task = await tasksCollection.findOne({ _id: new ObjectId(id) });

      if (!task) {
        return res
          .status(404)
          .send({ success: false, message: "Task not found" });
      }

      res.send({ success: true, task });
    });

    // 🪙 Update users coin balance
    app.patch("/users/coins/:email", async (req, res) => {
      try {
        const email = req.params.email;
        const { coins } = req.body;

        //input check
        if (!email || coins === undefined) {
          return res
            .status(400)
            .send({ message: "Email and coins are required" });
        }

        //update db
        const result = await usersCollection.updateOne(
          { email },
          { $set: { coins: coins } }
        );

        if (result.modifiedCount > 0) {
          res.send({ message: "Coin updated successfully", success: true });
        } else {
          res
            .status(404)
            .send({ message: "User not found or coin not changed" });
        }
      } catch (error) {
        console.error("Error updating coin", error);
        res.status(500).send({ message: "Internal server error" });
      }
    });

    //update users coins when approve withdraw
    app.patch("/users/decrease-coins/:email", async (req, res) => {
      const email = req.params.email;
      const { coins } = req.body; // Number of coins to deduct

      try {
        const result = await usersCollection.updateOne(
          { email },
          { $inc: { coins: -coins } }
        );

        res.send(result);
      } catch (error) {
        console.error("Coin deduction failed:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    // get api for task based on buyer
    app.get("/tasks", async (req, res) => {
      try {
        const { email, completion_date, title } = req.query;

        const query = {};

        if (email) {
          query.email = email;
        }

        if (completion_date) {
          query.completion_date = completion_date;
        }

        if (title) {
          query.title = title;
        }

        const option = {
          sort: { createdAt: -1 },
        };

        // console.log("task query", query);

        const tasks = await tasksCollection.find(query, option).toArray();
        res.send(tasks);
      } catch (error) {
        console.error("Error fetching tasks", error);
        res.status(500).send({ message: "failed to get tasks" });
      }
    });

    //get all the api for admin
    app.get("/tasks/for/admin", async (req, res) => {
      try {
        const tasks = await tasksCollection.find().toArray();

        if (tasks.length === 0) {
          return res.status(404).send({ message: "Task not found" });
        }
        res.send(tasks);
      } catch (error) {
        console.error("Error fetching tasks", error);
        res.status(500).send({ message: "failed to get tasks" });
      }
    });

    //delete task api for admin
    app.delete("/task/delete/:id", async (req, res) => {
      const { id } = req.params;

      try {
        const result = await tasksCollection.deleteOne({
          _id: new ObjectId(id),
        });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Error deleting task", error });
      }
    });

    //task update api
    app.patch("/tasks/:id", async (req, res) => {
      const { id } = req.params;
      const { title, description, submission_info } = req.body;

      const updateDoc = {
        $set: {
          ...(title && { title }),
          ...(description && { description }),
          ...(submission_info && { submission_info }),
        },
      };

      try {
        const result = await tasksCollection.updateOne(
          { _id: new ObjectId(id) },
          updateDoc
        );
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Update failed", err: error });
      }
    });

    //simple delete api
    // app.delete("/tasks/:id", async (req, res) => {
    //   const id = req.params.id;
    //   const result = await tasksCollection.deleteOne({
    //     _id: new ObjectId(id),
    //   });

    //   if (result.deletedCount > 0) {
    //     res.send({ success: true });
    //   } else {
    //     res.status(404).send({ success: false, message: "Task not found" });
    //   }
    // });

    //delete a data from task collection

    // delete api

    app.delete("/tasks/:id", async (req, res) => {
      const { id } = req.params;

      try {
        //1: find the task first
        const task = await tasksCollection.findOne({ _id: new ObjectId(id) });
        if (!task) {
          return res
            .status(404)
            .send({ success: false, message: "Tasknot found" });
        }

        //2: delete the task
        const deleteResult = await tasksCollection.deleteOne({
          _id: new ObjectId(id),
        });

        //3: calculate refill amount
        const refillAmount =
          parseInt(task.required_workers) * parseInt(task.payable_amount);

        //4: Refund coin if task is uncompleted
        if (task.status === "pending") {
          await usersCollection.updateOne(
            { email: task.email },
            { $inc: { coins: refillAmount } } //add coin back
          );
        }

        res.send({
          success: true,
          deletedCount: deleteResult.deletedCount,
          refill: task.status === "pending" ? refillAmount : 0,
        });
      } catch (error) {
        console.error("Delete task error:", error);
        res
          .status(500)
          .send({ success: false, message: "Failed to delete task" });
      }
    });

    //payment api for purchaseCoin
    app.post("/api/payments", async (req, res) => {
      try {
        const { email, coins, amount, paymentMethod, paidAt } = req.body;

        const coinAmount = Number(coins);
        const amountValue = Number(amount);

        if (!email || isNaN(coinAmount) || isNaN(amountValue)) {
          return res
            .status(400)
            .send({ success: false, message: "Invalid fields" });
        }

        const transactionId = `txn_${Date.now()}_${Math.floor(
          Math.random() * 10000
        )}`;

        // Save payment
        await paymentsCollection.insertOne({
          email,
          coins: coinAmount,
          amount: amountValue,
          paymentMethod,
          paidAt,
          transactionId,
        });

        // Update coin balance
        const updateResult = await usersCollection.updateOne(
          { email },
          { $inc: { coins: coinAmount } }
        );

        if (updateResult.modifiedCount === 0) {
          return res
            .status(404)
            .send({ success: false, message: "User not found" });
        }

        res.send({ success: true, transactionId });
      } catch (error) {
        console.error("Payment error:", error);
        res.status(500).send({ success: false, message: "Server Error" });
      }
    });

    //payment history api
    app.get("/api/payments/history", async (req, res) => {
      try {
        const { email } = req.query;

        if (!email) {
          return res
            .status(400)
            .send({ success: false, message: "Email is required" });
        }

        const payments = await paymentsCollection
          .find({ email })
          .sort({ paidAt: -1 }) // newest fast
          .toArray();
        res.send({ success: true, payments });
      } catch (error) {
        console.error("Fetch payment history error:", error);
        res
          .status(500)
          .send({ success: false, message: "Internal Server Error" });
      }
    });

    //task submit api
    app.post("/submissions", async (req, res) => {
      try {
        const {
          task_id,
          title,
          payable_amount,
          worker_email,
          worker_name,
          buyer_name,
          buyer_email,
          submission_details,
          submission_date,
          status,
        } = req.body;
        // console.log(req.body);

        if (
          !task_id ||
          !title ||
          !payable_amount ||
          !worker_email ||
          !worker_name ||
          !buyer_name ||
          !buyer_email ||
          !submission_details ||
          !submission_date ||
          !status
        ) {
          return res.status(400).send({ message: "Missing required fields" });
        }

        const submission = {
          task_id,
          title,
          payable_amount,
          worker_email,
          worker_name,
          buyer_name,
          buyer_email,
          submission_details,
          submission_date,
          status,
        };

        const result = await submissionsCollection.insertOne(submission);
        res.status(201).send({ insertedId: result.insertedId });
      } catch (error) {
        console.error("Error saving submission:", error);
        res.status(500).send({ message: "Server error" });
      }
    });

    //post withdrawals with
    app.post("/withdrawals", async (req, res) => {
      const withdrawal = req.body;

      const user = await usersCollection.findOne({
        email: withdrawal.worker_email,
      });
      const userCoin = user.coins;
      // console.log("userCoin", userCoin);

      const pendingWithdraw = await withdrawalsCollection
        .find({
          worker_email: withdrawal.worker_email,
          status: "pending",
        })
        .sort({ withdraw_date: -1 })
        .toArray();

      //reduce from withdraw collectin's pending withdraw
      const totalPendingAmount = pendingWithdraw.reduce(
        (sum, item) => sum + (item.withdrawal_coin || 0),
        0
      );
      const remainingWithdrawableCoins = userCoin - totalPendingAmount;
      if (withdrawal.withdrawal_coin < 200) {
        res.status(400).send({
          message: "You can't withdraw less than 200 coins!",
          success: false,
        });
      }

      //Checking whether a specific user has withdrawable coins after requesting a withdrawal
      if (remainingWithdrawableCoins >= withdrawal.withdrawal_coin) {
        const result = await withdrawalsCollection.insertOne(withdrawal);

        if (result.insertedId) {
          res.send({ insertedId: result.insertedId, success: true });
        } else {
          res
            .status(500)
            .send({ message: "Failed to insert withdrawal request" });
        }
      } else {
        res.status(400).send({
          message: "Insuffient balance!",
          success: false,
        });
      }
    });

    //get withdraw api for admin from withdrawalsCollection
    app.get("/withdraws", async (req, res) => {
      try {
        const withdraws = await withdrawalsCollection
          .find({ status: "pending" })
          .sort({ withdraw_date: -1 })
          .toArray();
        res.send({ success: true, withdraws });
      } catch (error) {
        console.error("Failed to fetching withdraws", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //get api from withdrawCollection based on user for pending withdraw
    app.get("/withdraw/user/pending", async (req, res) => {
      try {
        const { email } = req.query;

        if (!email) {
          return res
            .status(400)
            .send({ success: false, message: "Email is required" });
        }
        const user = await usersCollection.findOne({ email });
        const userCoin = user.coins;
        // console.log("mainCoins", mainCoins);

        const pendingWithdraw = await withdrawalsCollection
          .find({
            worker_email: email,
            status: "pending",
          })
          .sort({ withdraw_date: -1 })
          .toArray();

        const totalPendingAmount = pendingWithdraw.reduce(
          (sum, item) => sum + (item.withdrawal_coin || 0),
          0
        );
        const remainingWithdrawableCoins = userCoin - totalPendingAmount;
        res.send({ success: true, pendingWithdraw });
        // console.log("totalPendingAmount", totalPendingAmount);
      } catch (error) {
        console.error("Failed to fetching");
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    //patch api for update withdraw status
    app.patch("/withdraw/approve/:id", async (req, res) => {
      try {
        const withdrawId = req.params.id;
        const withdraw = await withdrawalsCollection.findOne({
          _id: new ObjectId(withdrawId),
        });

        if (!withdraw) {
          return res.status(404).send({ message: "Withdraw not found" });
        }

        // const workerEmail = withdraw.worker_email;

        const result = await withdrawalsCollection.updateOne(
          { _id: new ObjectId(withdrawId) },
          { $set: { status: "approved" } }
        );
        res.send({ message: "Withdraw requist approved", result });
      } catch (error) {
        res.status(500).send({ message: "Failed to approve withdraw", error });
      }
    });

    // api for adding "deliveed" in the task
    app.patch("/tasks/:id/delivered", async (req, res) => {
      try {
        const { id } = req.params;

        const { delivered = true } = req.body;

        const result = await tasksCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { delivered } }
        );

        if (result.matchedCount === 0) {
          return res.status(404).send({ message: "Task not found" });
        }

        res.send({
          message: "Task updated with delivered field",
          modifiedCount: result.modifiedCount,
        });
      } catch (error) {
        console.error("Error updating task:", error);
        res.status(500).send({ message: "Server error" });
      }
    });

    //get submission status for worker
    // app.get("/submissions/status/:id", async (req, res) => {
    //   const submissionId = req.params.id;

    //   try {
    //     const query = { _id: new ObjectId(submissionId) };
    //     const submission = await submissionsCollection.findOne(query, {
    //       projection: { status: 1 },
    //     });

    //     if (!submission) {
    //       return res.status(404).json({ message: "Submission not found" });
    //     }

    //     res.json({ status: submission.status });
    //   } catch (error) {
    //     console.error("Error fetching submission status:", error);
    //     res.status(500).json({ message: "Internal server error" });
    //   }
    // });

    app.get("/submissions/status/:id", async (req, res) => {
      const taskId = req.params.id;

      try {
        // query by task_id as string
        const query = { task_id: taskId };
        const submission = await submissionsCollection.findOne(query, {
          projection: { status: 1 },
        });

        if (!submission) {
          return res.status(404).json({ message: "Submission not found" });
        }

        res.json({ status: submission.status });
      } catch (error) {
        console.error("Error fetching submission status:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    });

    //buyer stats
    app.get("/buyer-stats", async (req, res) => {
      try {
        const email = req.query.email;

        if (!email) {
          return res.status(400).send({ error: "Email is required" });
        }

        //  Fetch tasks added by the buyer
        const tasks = await tasksCollection.find({ email: email }).toArray();

        const totalTaskCount = tasks.length;
        const pendingWorkerCount = tasks.reduce((sum, task) => {
          return sum + parseInt(task.required_workers || 0);
        }, 0);

        //  Fetch payments made by the buyer
        const payments = await paymentsCollection
          .find({ email: email })
          .toArray();

        const totalPayment = payments.reduce((sum, payment) => {
          return sum + parseFloat(payment.amount || 0);
        }, 0);

        //  Return result
        res.send({
          totalTaskCount,
          pendingWorkerCount,
          totalPayment: parseFloat(totalPayment.toFixed(2)),
        });
      } catch (error) {
        console.error("Buyer Stats API error:", error);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });

    // GET all pending submissions for a buyer's tasks
    app.get("/buyer-pending-tasks", async (req, res) => {
      try {
        const buyerEmail = req.query.email;
        if (!buyerEmail) {
          return res.status(400).send({ message: "Email is required" });
        }

        const submissions = await submissionsCollection
          .find({ buyer_email: buyerEmail, status: "pending" })
          .toArray();

        res.send(submissions);
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch submissions", error });
      }
    });

    //task status update on submission collection
    app.patch("/submissions/approve/:id", async (req, res) => {
      try {
        const submissionId = req.params.id;
        const submission = await submissionsCollection.findOne({
          _id: new ObjectId(submissionId),
        });

        if (!submission) {
          return res.status(404).send({ message: "Submission not found" });
        }

        const workerEmail = submission.worker_email;
        const payableAmount = parseFloat(submission.payable_amount);

        await usersCollection.updateOne(
          { email: workerEmail },
          { $inc: { coins: payableAmount } }
        );

        const result = await submissionsCollection.updateOne(
          { _id: new ObjectId(submissionId) },
          { $set: { status: "approved" } }
        );

        res.send({ message: "Submission approved and coins updated", result });
      } catch (error) {
        res
          .status(500)
          .send({ message: "Failed to approve submission", error });
      }
    });

    // PATCH /submissions/reject/:id
    app.patch("/submissions/reject/:id", async (req, res) => {
      try {
        const submissionId = req.params.id;

        // Step 1: Find the submission
        const submission = await submissionsCollection.findOne({
          _id: new ObjectId(submissionId),
        });

        if (!submission) {
          return res.status(404).send({ message: "Submission not found" });
        }

        // Correct field name: task_id, not taskId
        const taskId = submission.task_id;
        if (!taskId) {
          return res
            .status(400)
            .send({ message: "Task ID missing in submission" });
        }

        // Step 2: Update submission status to "rejected"
        const result1 = await submissionsCollection.updateOne(
          { _id: new ObjectId(submissionId) },
          { $set: { status: "rejected" } }
        );
        // console.log("modified count", result1.modifiedCount);

        // Step 3: Increase required_workers by 1
        // Make sure to convert string to Number before $inc
        const task = await tasksCollection.findOne({
          _id: new ObjectId(taskId),
        });

        if (!task) {
          return res.status(404).send({ message: "Task not found" });
        }

        let requiredWorkers = parseInt(task.required_workers);
        if (isNaN(requiredWorkers)) {
          requiredWorkers = 0; // fallback to 0 if parse fails
        }

        const result2 = await tasksCollection.updateOne(
          { _id: new ObjectId(taskId) },
          { $set: { required_workers: requiredWorkers + 1 } }
        );

        res.send({
          message: "Submission rejected and worker slot reopened",
          submissionUpdate: result1,
          taskUpdate: result2,
        });
      } catch (error) {
        console.error("Reject API Error:", error);
        res
          .status(500)
          .send({ message: "Internal server error", error: error.message });
      }
    });

    // GET all submissions by a worker (user) using their email
    app.get("/submissions/user/:email", async (req, res) => {
      const email = req.params.email;

      try {
        const submissions = await submissionsCollection
          .find({ worker_email: email })
          .toArray();

        res.json({
          success: true,
          count: submissions.length,
          submissions,
        });
      } catch (error) {
        console.error("Error fetching submissions by user:", error);
        res.status(500).json({ success: false, message: "Server error" });
      }
    });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

//simple api
app.get("/", (req, res) => {
  res.send("🎉earnly server is running");
});

//start server
app.listen(port, () => {
  console.log(`server is listening at http://localhost:${port}`);
});
