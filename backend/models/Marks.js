const mongoose = require("mongoose");

const markSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  semester: Number,
  cgpa: Number,
  subjects: Number,
});

module.exports = mongoose.model("Mark", markSchema);