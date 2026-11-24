
const mongoose = require("mongoose");

const connectDatabase = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 2500,
        });

        console.log("MongoDB connected successfully");
        console.log(`Database: ${mongoose.connection.name}`);
    } catch (error) {
        console.warn("[DATABASE WARNING] MongoDB connection failed:", error.message);
        console.warn("[DATABASE WARNING] Continuing in live-streaming mode (database persistence disabled until MongoDB is started).");
    }
};

module.exports = connectDatabase;
