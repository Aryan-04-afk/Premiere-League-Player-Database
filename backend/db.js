const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    const db   = conn.connection.db;

    const [collections, playerCount] = await Promise.all([
      db.listCollections().toArray(),
      db.collection('players').countDocuments(),
    ]);

    console.log(`\n  MongoDB connected`);
    console.log(`  Host       : ${conn.connection.host}`);
    console.log(`  Database   : ${db.databaseName}`);
    console.log(`  Collections: ${collections.map(c => c.name).join(', ')}`);
    console.log(`  Players    : ${playerCount} documents\n`);
  } catch (err) {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  }
};

module.exports = connectDB;
