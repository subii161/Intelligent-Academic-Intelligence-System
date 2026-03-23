const express = require("express");
const protect = require("../middleware/authMiddleware");
const Student = require("../models/Student");
const multer = require("multer");
const path = require("path");
const User = require("../models/User");
const AttendanceSession = require("../models/AttendanceSession");

const router = express.Router();
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

/* ================= STUDENT DASHBOARD ================= */
const Achievement = require("../models/Achievement");

router.get("/dashboard", protect, async (req, res) => {
  try {

    const student = await Student.findOne({ userId: req.user.id });

    const achievements = await Achievement.find({
      studentId: req.user.id
    });

    const totalAchievements = achievements.length;

    const cgpa =
      student?.marks?.length
        ? student.marks.reduce(
            (acc, sem) => acc + (sem.cgpa || 0),
            0
          ) / student.marks.length
        : 0;

    res.json({
      attendance: student?.attendance || 0,
      cgpa: Number(cgpa.toFixed(2)),
      currentSemester: student?.marks?.length || 1,
      marks: student?.marks || [],
      totalAchievements
    });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= UPDATE ATTENDANCE ================= */
router.put("/update-attendance/:id", protect, async (req, res) => {
  try {
    const { attendance } = req.body;

    const student = await Student.findOneAndUpdate(
      { userId: req.params.id },
      { attendance: Number(attendance) },
      { new: true }
    );

    if (!student) {
      return res.status(404).json({ message: "Student record not found" });
    }

    res.json({
      message: "Attendance updated successfully",
      attendance: student.attendance
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/add-note", protect, async (req, res) => {
  try {
    const { title, content } = req.body;

    let student = await Student.findOne({ userId: req.user.id });

    if (!student) {
      student = await Student.create({
        userId: req.user.id,
        notes: []
      });
    }

    student.notes.push({ title, content });
    await student.save();

    res.json({ message: "Note added successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/notes", protect, async (req, res) => {
  try {
    const student = await Student.findOne({ userId: req.user.id });

    res.json(student?.notes || []);

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

router.delete("/delete-note/:noteId", protect, async (req, res) => {
  try {
    const student = await Student.findOne({ userId: req.user.id });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    student.notes = student.notes.filter(
      note => note._id.toString() !== req.params.noteId
    );

    await student.save();

    res.json({ message: "Note deleted successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= MARK ATTENDANCE VIA QR OR OTP ================= */
router.post("/mark-qr-attendance", protect, async (req, res) => {
  try {
    const { sessionId, otp } = req.body;

    if (!sessionId && !otp) {
      return res.status(400).json({ message: "Either QR scan (sessionId) or OTP is required." });
    }

    // Attempt to find a matching active session
    let query = { isActive: true, expiresAt: { $gt: new Date() } };
    if (sessionId) {
      query.sessionId = sessionId;
    } else if (otp) {
      query.otp = otp;
    }

    const session = await AttendanceSession.findOne(query);

    if (!session) {
      return res.status(400).json({ message: "Invalid or expired session. Please ask the faculty to generate a new QR." });
    }

    // Now update student record
    let student = await Student.findOne({ userId: req.user.id });

    if (!student) {
      student = await Student.create({
        userId: req.user.id,
        attendance: 0,
        attendanceRecords: [],
        marks: []
      });
    }

    const date = session.date;
    const timeSlot = session.timeSlot;
    const status = "Present";

    const existingRecordIndex = student.attendanceRecords.findIndex(r => r.date === date);

    if (existingRecordIndex >= 0) {
      const record = student.attendanceRecords[existingRecordIndex];
      const slotIndex = record.slots.findIndex(s => s.time === timeSlot);

      if (slotIndex >= 0) {
        // Prevent duplicate marking
        if (record.slots[slotIndex].status === "Present") {
           return res.status(400).json({ message: "Attendance already marked for this slot." });
        }
        record.slots[slotIndex].status = status; 
      } else {
        record.slots.push({ time: timeSlot, status }); 
      }
    } else {
      student.attendanceRecords.push({
        date,
        slots: [{ time: timeSlot, status }]
      });
    }

    // Recalculate attendance
    let totalSlots = 0;
    let presentSlots = 0;

    student.attendanceRecords.forEach(record => {
      record.slots.forEach(slot => {
        totalSlots++;
        if (slot.status === "Present") {
          presentSlots++;
        }
      });
    });

    if (totalSlots > 0) {
      student.attendance = Math.round((presentSlots / totalSlots) * 100);
    } else {
      student.attendance = 0;
    }

    await student.save();

    res.json({ message: "Attendance marked successfully! 🎉", newAttendanceScore: student.attendance });

  } catch (error) {
    console.error("Mark QR attendance error:", error);
    res.status(500).json({ message: "Server Error marking attendance" });
  }
});


/* FIND FACULTY BY EMAIL */

router.get("/find-faculty/:email", protect, async (req, res) => {

  try {

    const faculty = await User.findOne({
      email: req.params.email,
      role: "Faculty"
    });

    if (!faculty) {
      return res.status(404).json({ message: "Faculty not found" });
    }

    res.json(faculty);

  } catch (error) {

    console.log(error);
    res.status(500).json({ message: "Server error" });

  }

});

/* ================= GET MY GROUP ================= */

const Group = require("../models/Group");

router.get("/my-group", protect, async (req, res) => {

  try {

    const userId = req.user._id;

    const group = await Group.findOne({
      students: userId
    }).populate("students", "name email");

    if (!group) {
      return res.json(null);
    }

    res.json({
      groupName: group.groupName,
      members: group.students
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }

});

router.get("/chat-users", protect, async (req, res) => {

  try {

    const users = await User.find({
      role: "Faculty"
    }).select("name email");

    res.json(users);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }

});

module.exports = router;