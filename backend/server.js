const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const facultyRoutes = require("./routes/facultyRoutes");
const achievementRoutes = require("./routes/achievementRoutes"); // ✅ ONLY ONCE
const studentRoutes = require("./routes/studentRoutes");
const messageRoutes = require("./routes/messageRoutes");

const app = express();

app.use(cors());
app.use(express.json());

mongoose.connect("mongodb://127.0.0.1:27017/academic_ai_system")
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.log(err));

  
/* ROUTES */
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/faculty", facultyRoutes);
app.use("/api/achievements", achievementRoutes); // ✅ ONLY ONCE
app.use("/api/student", studentRoutes);
app.use("/uploads", express.static("uploads"));
app.use("/api/achievements", achievementRoutes);
app.use("/api/messages", messageRoutes);

app.listen(5000, () => console.log("Server running on port 5000"));