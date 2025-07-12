const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const { MongoClient, ServerApiVersion } = require("mongodb");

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
    await client.connect();

    const db = client.db("earnlyDB");
    const usersCollection = db.collection("users");

    //create user
    app.post("/users", async (req, res) => {
      try {
        const { name, email, photo, category } = req.body;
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
          name,
          email,
          photo,
          category,
          coins,
          createdAt: readableTime,
          lastLogin: readableTime,
        };
        if (userExists) {
          const updateResult = await usersCollection.updateOne(
            { email },
            { $set: { lastLogin: readableTime } }
          );
          console.log("update result", updateResult);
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

        res.send({ exists: !!user });
      } catch (error) {
        console.error("check user by email failed:", error);
        res.status(500).send({ message: "internal server error" });
      }
    });

    //user category based get api
    app.get("/users", async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send({ message: "email query is required" });
      }

      try {
        const user = await usersCollection.findOne({ email });

        if (!user) {
          return res.status(404).send({ message: "user not found" });
        }

        res.send({ category: user.category || "user" });
      } catch (error) {
        console.error("error fetching user category:", error);
        res.status(500).send({ message: "server error" });
      }
    });

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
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
