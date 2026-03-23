const express = require("express");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const Achievement = require("../models/Achievement");
const multer = require("multer");
const path = require("path");

/* ================= MULTER CONFIG ================= */

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    cb(
      null,
      Date.now() + "-" + file.originalname
    );
  }
});

const upload = multer({ storage });

/* ================= GET STUDENT ACHIEVEMENTS ================= */

router.get("/", protect, async (req, res) => {
  try {

    const achievements = await Achievement.find({
      studentId: req.user.id
    }).sort({ createdAt: -1 });

    res.json(achievements);

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= SUBMIT ACHIEVEMENT ================= */

router.post(
  "/submit",
  protect,
  upload.single("file"),
  async (req, res) => {
    try {

      const { title, description, category, date } = req.body;

      const newAchievement = new Achievement({
        studentId: req.user.id,
        title,
        description,
        category,
        date,
        fileUrl: req.file ? req.file.path : "",
        addedBy: req.user.id
      });

      await newAchievement.save();

      res.json({ message: "Achievement submitted" });

    } catch (err) {
      console.log(err);
      res.status(500).json({ message: "Server error" });
    }
  }
);

/* ===== GET ACHIEVEMENTS BY STUDENT (FOR FACULTY) ===== */

router.get("/student/:studentId", protect, async (req, res) => {
  try {

    const achievements = await Achievement.find({
      studentId: req.params.studentId
    }).sort({ createdAt: -1 });

    res.json(achievements);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/* ================= GET ALL ACHIEVEMENTS ================= */

router.get("/all", protect, async (req, res) => {
  try {
    if (req.user.role !== "Admin" && req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const achievements = await Achievement.find()
      .populate("studentId", "name email department")
      .sort({ createdAt: -1 });

    res.json(achievements);

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= GET PENDING ACHIEVEMENTS ================= */

router.get("/pending", protect, async (req, res) => {
  try {
    if (req.user.role !== "Admin" && req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const achievements = await Achievement.find({ status: "Pending" })
      .populate("studentId", "name email department")
      .sort({ createdAt: -1 });

    // If Faculty, only show pending achievements for students in their own department
    let filteredAchievements = achievements;
    if (req.user.role === "Faculty") {
      filteredAchievements = achievements.filter(
        (ach) => ach.studentId && ach.studentId.department === req.user.department
      );
    }

    res.json(filteredAchievements);

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= APPROVE/REJECT ACHIEVEMENT ================= */

router.put("/approve/:id", protect, async (req, res) => {
  try {
    if (req.user.role !== "Admin" && req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { status } = req.body;
    
    const achievement = await Achievement.findById(req.params.id);
    if (!achievement) {
      return res.status(404).json({ message: "Achievement not found" });
    }

    achievement.status = status;
    await achievement.save();

    res.json({ message: "Status updated successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;