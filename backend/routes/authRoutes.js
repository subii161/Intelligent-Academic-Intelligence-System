const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const protect = require("../middleware/authMiddleware"); // 🔥 IMPORTANT

/* ================= REGISTER ================= */
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role, department } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      name,
      email: cleanEmail,
      password: hashedPassword,
      role,
      department,
      mustChangePassword: false // 🔥 default false for normal register
    });

    res.status(201).json({ message: "Registered successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= LOGIN ================= */
router.post("/login", async (req, res) => {
  try {

    const { email, password } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    // 1️⃣ Check user exists
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    // 2️⃣ Compare password correctly
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    // 3️⃣ Generate token
    const token = jwt.sign(
      { id: user._id },
      "secretkey",
      { expiresIn: "7d" }
    );

    res.json({
      token,
      id: user._id,
      name: user.name,
      role: user.role,
      department: user.department,
      mustChangePassword: user.mustChangePassword || false
    });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= CHANGE PASSWORD ================= */
router.post("/change-password", protect, async (req, res) => {
  try {

    const { newPassword } = req.body;

    const user = await User.findById(req.user._id); // 🔥 FIXED

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const hashed = await bcrypt.hash(newPassword, 10);

    user.password = hashed;
    user.mustChangePassword = false; // 🔥 remove first login flag

    await user.save();

    res.json({ message: "Password updated successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


module.exports = router;