import mongoose from "mongoose";

let inMemoryMongo = null;

export const connectDB = async (customUri) => {
  if (mongoose.connection.readyState === 1) return;
  const mongoUri = customUri || process.env.MONGODB_URI || process.env.MONGO_URI || "mongodb://127.0.0.1:27017/lastpuff";
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2000 });
    if (process.env.NODE_ENV !== "test") {
      console.log("MongoDB Connected to:", mongoUri.startsWith("mongodb+srv") ? "Atlas Cluster" : mongoUri);
    }
  } catch (err) {
    if (process.env.NODE_ENV === "development" || !process.env.NODE_ENV) {
      console.warn("Local MongoDB daemon unreachable (" + err.message + "). Launching in-memory MongoDB for local development...");
      try {
        const { MongoMemoryServer } = await import("mongodb-memory-server");
        inMemoryMongo = await MongoMemoryServer.create();
        const memoryUri = inMemoryMongo.getUri();
        await mongoose.connect(memoryUri);
        console.log("In-Memory MongoDB Connected at:", memoryUri);
        return;
      } catch (memErr) {
        console.error("Failed to start in-memory MongoDB:", memErr.message);
      }
    }
    if (process.env.NODE_ENV !== "test") {
      console.error("MongoDB Connection Error:", err.message);
      process.exit(1);
    } else {
      throw err;
    }
  }
};

