const express = require("express");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const User = require("../models/User");
const Student = require("../models/Student");
const AttendanceSession = require("../models/AttendanceSession");

/* ================= GET FACULTY STUDENTS ================= */
router.get("/students", protect, async (req, res) => {
  try {
    if (req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const department = req.user.department;

    const users = await User.find({
      role: "Student",
      department: department
    }).sort({ rollNumber: 1 });

    const students = await Promise.all(
      users.map(async (user) => {
        const academic = await Student.findOne({ userId: user._id });

        const cgpa =
          academic?.marks?.length
            ? academic.marks.reduce(
              (acc, sem) => acc + (sem.cgpa || 0),
              0
            ) / academic.marks.length
            : 0;

        return {
          _id: user._id,
          name: user.name,
          email: user.email,
          rollNumber: user.rollNumber,

          // 🔥 Personal Details
          phone: user.phone,
          address: user.address,
          parentName: user.parentName,
          parentOccupation: user.parentOccupation,
          permanentRegisterNumber: user.permanentRegisterNumber,

          // 🔥 Certificates
          tenthMarksheet: user.tenthMarksheet,
          twelfthMarksheet: user.twelfthMarksheet,
          degreeCertificate: user.degreeCertificate,

          // 🔥 Academic
          attendance: academic?.attendance || 0,
          attendanceRecords: academic?.attendanceRecords || [],
          marks: academic?.marks || [],
          cgpa: Number(cgpa.toFixed(2))
        };
      })
    );

    res.json(students);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


/* ================= UPDATE ATTENDANCE ================= */
router.put("/update-attendance/:id", protect, async (req, res) => {
  try {
    if (req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { attendance } = req.body;

    if (attendance < 0 || attendance > 100) {
      return res.status(400).json({
        message: "Attendance must be between 0 and 100"
      });
    }

    let student = await Student.findOne({
      userId: req.params.id
    });

    // Auto create academic record if not exists
    if (!student) {
      student = await Student.create({
        userId: req.params.id,
        attendance: Number(attendance),
        marks: []
      });
    } else {
      student.attendance = Number(attendance);
      await student.save();
    }

    res.json({ message: "Attendance updated successfully" });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


/* ================= REAL-TIME MARK ATTENDANCE (TIME SLOTS) ================= */
router.post("/mark-attendance", protect, async (req, res) => {
  try {
    if (req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { studentId, date, timeSlot, status } = req.body;

    if (!studentId || !date || !timeSlot || !status) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    if (!["Present", "Absent"].includes(status)) {
      return res.status(400).json({ message: "Status must be Present or Absent" });
    }

    let student = await Student.findOne({ userId: studentId });

    if (!student) {
      student = await Student.create({
        userId: studentId,
        attendance: 0,
        attendanceRecords: [],
        marks: []
      });
    }

    // Upsert the specific time slot for the daily record
    const existingRecordIndex = student.attendanceRecords.findIndex(r => r.date === date);

    if (existingRecordIndex >= 0) {
      const record = student.attendanceRecords[existingRecordIndex];
      const slotIndex = record.slots.findIndex(s => s.time === timeSlot);

      if (slotIndex >= 0) {
        record.slots[slotIndex].status = status; // Update existing slot
      } else {
        record.slots.push({ time: timeSlot, status }); // Add new slot to date
      }
    } else {
      // Create entirely new date record with the first slot
      student.attendanceRecords.push({
        date,
        slots: [{ time: timeSlot, status }]
      });
    }

    // Auto-calculate the overall percentage based on ALL SLOTS across ALL DAYS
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

    res.json({
      message: "Attendance marked successfully",
      attendance: student.attendance,
      attendanceRecords: student.attendanceRecords
    });

  } catch (error) {
    console.error("Mark attendance error:", error);
    res.status(500).json({ message: error.message });
  }
});


/* ================= START QR/OTP ATTENDANCE SESSION ================= */
router.post("/start-qr-session", protect, async (req, res) => {
  try {
    if (req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { date, timeSlot } = req.body;
    
    if (!date || !timeSlot) {
      return res.status(400).json({ message: "Date and TimeSlot are required" });
    }

    const sessionId = `SESS_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const otp = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digit OTP

    const expiresAt = new Date(Date.now() + 10 * 1000); // 10 seconds expiration

    const session = await AttendanceSession.create({
      facultyId: req.user._id,
      date,
      timeSlot,
      sessionId,
      otp,
      expiresAt,
      isActive: true
    });

    res.json({
      message: "Session created successfully",
      sessionId: session.sessionId,
      otp: session.otp,
      expiresAt: session.expiresAt
    });

  } catch (error) {
    console.error("Start QR session error:", error);
    res.status(500).json({ message: "Server Error starting session" });
  }
});

/* ================= STOP QR/OTP ATTENDANCE SESSION ================= */
router.post("/stop-qr-session", protect, async (req, res) => {
  try {
    if (req.user.role !== "Faculty") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { sessionId } = req.body;

    const session = await AttendanceSession.findOneAndUpdate(
      { sessionId, facultyId: req.user._id },
      { isActive: false },
      { new: true }
    );

    if (!session) {
       return res.status(404).json({ message: "Session not found" });
    }

    res.json({ message: "Session stopped successfully" });

  } catch (error) {
    console.error("Stop QR session error:", error);
    res.status(500).json({ message: "Server Error stopping session" });
  }
});


const Achievement = require("../models/Achievement");

/* ================= APPROVE / REJECT ACHIEVEMENT ================= */

router.put(
  "/approve-achievement/:achievementId",
  protect,
  async (req, res) => {
    try {

      if (req.user.role !== "Faculty" && req.user.role !== "Admin") {
        return res.status(403).json({ message: "Access denied" });
      }

      const { achievementId } = req.params;
      const { status } = req.body; // "Approved" or "Rejected"

      const achievement = await Achievement.findById(achievementId);

      if (!achievement) {
        return res.status(404).json({ message: "Achievement not found" });
      }

      achievement.status = status;

      await achievement.save();

      res.json({ message: "Achievement status updated successfully" });

    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

router.get("/achievements", protect, async (req, res) => {
  try {

    if (req.user.role !== "Faculty" && req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const achievements = await Achievement.find({ status: "Pending" })
      .populate("studentId", "name email department");

    res.json(achievements);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/* ================= GET ALL ACHIEVEMENTS OF ONE STUDENT ================= */
router.get("/student-achievements/:id", protect, async (req, res) => {
  try {
    if (req.user.role !== "Faculty" && req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const achievements = await Achievement.find({
      studentId: req.params.id,
    }).sort({ createdAt: -1 });

    res.json(achievements);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/find-student/:email", protect, async (req, res) => {

  try {

    const student = await User.findOne({
      email: req.params.email,
      role: "Student"
    });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    res.json(student);

  } catch (error) {

    res.status(500).json({ message: error.message });

  }

});

router.get("/chat-users", protect, async (req, res) => {

  try {

    const users = await User.find({
      role: "Student"
    }).select("name email");

    res.json(users);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }

});
module.exports = router;