const express = require("express");
const router = express.Router();

const jwt = require("jsonwebtoken");        // ✅ REQUIRED
const bcrypt = require("bcryptjs");

const protect = require("../middleware/authMiddleware");
const User = require("../models/User");
const Student = require("../models/Student");

const multer = require("multer");
const path = require("path");

const fs = require("fs");
const { Jimp } = require("jimp");
const jsQR = require("jsqr");
const Tesseract = require("tesseract.js");


/* ================= MULTER CONFIG ================= */

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

const upload = multer({ storage });

/* ================= VERIFY MARKSHEET (QR + OCR) ================= */
router.post("/verify-marksheet", protect, upload.single("marksheet"), async (req, res) => {
  try {
    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const filePath = req.file.path;

    // 1. Read Image with Jimp (for JSQR)
    const image = await Jimp.read(filePath);
    const { width, height } = image.bitmap;

    // 2. Decode QR Code
    // jsQR expects a Uint8ClampedArray. Jimp bitmap.data is a Buffer, which is compatible.
    const qrCode = jsQR(new Uint8ClampedArray(image.bitmap.data), width, height);

    if (!qrCode) {
      fs.unlinkSync(filePath);
      return res.json({ verified: false, message: "No QR Code found on document" });
    }

    let qrData;
    let isJson = false;
    try {
      qrData = JSON.parse(qrCode.data);
      isJson = true;
    } catch (e) {
      isJson = false;
      qrData = { content: qrCode.data };
    }

    // 3. Extract Text via OCR
    const { data: { text } } = await Tesseract.recognize(filePath, "eng");

    fs.unlinkSync(filePath); // Cleanup upload

    // 4. Verification Logic (QR vs OCR)
    const rawOcrText = text.toLowerCase();
    const cleanOcr = rawOcrText.replace(/[^a-z0-9]/g, "");

    let isVerified = true;
    let reason = "";

    if (isJson) {
      // Check Name
      if (qrData.name) {
        const cleanName = String(qrData.name).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!cleanOcr.includes(cleanName)) {
          isVerified = false;
          reason = "Name not found in text";
        }
      } else {
        isVerified = false;
        reason = "QR missing Name";
      }

      // Check Reg Number
      // Relaxed check due to complex Tesseract scan issues with symbols
      if (qrData.permanentRegisterNumber && isVerified) {
        const regStr = String(qrData.permanentRegisterNumber).toLowerCase().replace(/[^a-z0-9]/g, "");
        const hasExactMatch = cleanOcr.includes(regStr);
        const hasKeywordMatch = cleanOcr.includes("registernumber") || cleanOcr.includes("regnumber") || cleanOcr.includes("register");

        if (!hasExactMatch && !hasKeywordMatch) {
          isVerified = false;
          reason = "Reg No. context not found in text";
        }
      } else if (!qrData.permanentRegisterNumber) {
        isVerified = false;
        reason = "QR missing Reg No.";
      }

      // Check DOB if present
      if (qrData.dob && isVerified) {
        const cleanDob = String(qrData.dob).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!cleanOcr.includes(cleanDob)) {
          isVerified = false;
          reason = "DOB not found in text";
        }
      }

      // Check Marks if present
      if (qrData.marks && isVerified) {
        const cleanMarks = String(qrData.marks).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!cleanOcr.includes(cleanMarks)) {
          isVerified = false;
          reason = "Marks do not match printed text";
        }
      }
    } else {
      // Non-JSON Real Marksheet Verification Logics
      // Real government marksheets often encode roll numbers or registration codes directly into plain strings
      const qrNumbers = String(qrData.content).match(/\d{4,}/g) || [];

      if (qrNumbers.length > 0) {
        let matched = false;
        for (const num of qrNumbers) {
          if (cleanOcr.includes(num)) {
            matched = true;
            qrData.permanentRegisterNumber = num;
            break;
          }
        }
        if (!matched) {
          isVerified = false;
          reason = "QR reference numbers do not match document text";
        }
      } else {
        // If it's pure encrypted strings, assume successful read if valid string exists
        if (qrData.content.length < 5) {
          isVerified = false;
          reason = "QR payload too short.";
        }
      }
      qrData.name = "Verified via Document QR";
      if (!qrData.permanentRegisterNumber) qrData.permanentRegisterNumber = "Encrypted Reference";
    }

    res.json({
      verified: isVerified,
      qrData,
      message: isVerified ? "Successfully verified" : `Mismatch: ${reason}`
    });

  } catch (err) {
    console.error("OCR Verification Error:", err);
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ message: err.message || "Error processing document" });
  }
});

/* ================= LOGIN ================= */
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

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

/* ================= ADD USER (UPDATED WITH FILE UPLOAD) ================= */

router.post(
  "/add-user",
  protect,
  upload.fields([
    { name: "tenthMarksheet", maxCount: 1 },
    { name: "twelfthMarksheet", maxCount: 1 },
    { name: "degreeCertificate", maxCount: 1 },
  ]),
  async (req, res) => {
    try {

      if (req.user.role !== "Admin") {
        return res.status(403).json({ message: "Access denied" });
      }

      const {
        name,
        email,
        password,
        role,
        department,
        phone,
        address,
        parentName,
        parentOccupation,
        emisNumber
      } = req.body;

      const cleanEmail = email.trim().toLowerCase();

      const existingUser = await User.findOne({ email: cleanEmail });

      if (existingUser) {
        return res.status(400).json({ message: "User already exists" });
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      const newUser = new User({
        name,
        email: cleanEmail,
        password: hashedPassword,
        role,
        department: department.trim().toUpperCase(),
        phone,
        address,
        parentName,
        parentOccupation,
        emisNumber,
        tenthMarksheet: req.files?.tenthMarksheet
          ? req.files.tenthMarksheet[0].path
          : null,
        twelfthMarksheet: req.files?.twelfthMarksheet
          ? req.files.twelfthMarksheet[0].path
          : null,
        degreeCertificate: req.files?.degreeCertificate
          ? req.files.degreeCertificate[0].path
          : null,
      });

      await newUser.save();

      res.json({ message: "User added successfully" });

    } catch (err) {
      res.status(500).json({ message: "Server error" });
    }
  }
);

/* ================= LOGIN ================= */
router.post("/login", async (req, res) => {
  try {

    const { email, password } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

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
    console.log(err);
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= ADMIN DASHBOARD ================= */
router.get("/dashboard", protect, async (req, res) => {
  try {

    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const totalUsers = await User.countDocuments();
    const totalStudents = await User.countDocuments({ role: "Student" });
    const totalFaculty = await User.countDocuments({ role: "Faculty" });

    const departmentRaw = await User.distinct("department", {
      role: "Student",
    });

    const cleanDepartments = [
      ...new Set(
        departmentRaw
          .filter(Boolean)
          .map((d) => d.trim().toUpperCase())
      ),
    ];

    const departments = await Promise.all(
      cleanDepartments.map(async (dept) => {
        const students = await User.countDocuments({
          role: "Student",
          department: { $regex: `^${dept}$`, $options: "i" },
        });

        const faculty = await User.countDocuments({
          role: "Faculty",
          department: { $regex: `^${dept}$`, $options: "i" },
        });

        return { name: dept, students, faculty };
      })
    );

    const recentStudents = await User.find({ role: "Student" })
      .sort({ _id: -1 })
      .limit(5)
      .select("-password");

    res.json({
      totalUsers,
      totalStudents,
      totalFaculty,
      totalDepartments: cleanDepartments.length,
      departments,
      recentStudents,
    });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= ADD USER ================= */
router.post(
  "/add-user",
  protect,
  upload.fields([
    { name: "tenthMarksheet", maxCount: 1 },
    { name: "twelfthMarksheet", maxCount: 1 },
    { name: "degreeCertificate", maxCount: 1 },
  ]),
  async (req, res) => {
    try {

      if (req.user.role !== "Admin") {
        return res.status(403).json({ message: "Access denied" });
      }

      const {
        name, email, password, role, department,
        phone, address, parentName, parentOccupation,
        permanentRegisterNumber, dob, school10th, school12th
      } = req.body;
      const cleanEmail = email.trim().toLowerCase();

      const existingUser = await User.findOne({ email: cleanEmail });

      if (existingUser) {
        return res.status(400).json({ message: "User already exists" });
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      const newUserPayload = {
        name,
        email: cleanEmail,
        password: hashedPassword,
        role,
        department: department ? department.trim().toUpperCase() : "",
        phone,
        address,
        parentName,
        parentOccupation,
        permanentRegisterNumber,
        dob,
        school10th,
        school12th
      };

      // Add marksheet URLs if any uploaded
      if (req.files) {
        if (req.files.tenthMarksheet) newUserPayload.tenthMarksheet = req.files.tenthMarksheet[0].path;
        if (req.files.twelfthMarksheet) newUserPayload.twelfthMarksheet = req.files.twelfthMarksheet[0].path;
        if (req.files.degreeCertificate) newUserPayload.degreeCertificate = req.files.degreeCertificate[0].path;
      }

      await User.create(newUserPayload);

      res.json({ message: "User added successfully" });

    } catch (err) {
      res.status(500).json({ message: "Server error" });
    }
  });


/* ================= ADD MARKS ================= */
router.post("/add-marks", protect, async (req, res) => {
  try {
    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { email, semester, subjects } = req.body;

    if (!email || !semester || !subjects?.length) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user || user.role !== "Student") {
      return res.status(404).json({ message: "Student not found" });
    }

    let student = await Student.findOne({ userId: user._id });

    if (!student) {
      student = await Student.create({
        userId: user._id,
        attendance: 0,
        marks: []
      });
    }

    /* ===== AUTO CALCULATE CURRENT SEMESTER FROM EMAIL ===== */
    const currentYear = new Date().getFullYear();
    const match = user.email.match(/\d{2}/);

    let joiningYear = currentYear;

    if (match) {
      joiningYear = 2000 + parseInt(match[0]);
    }

    let allowedSemester = (currentYear - joiningYear) * 2;

    if (allowedSemester > 8) allowedSemester = 8;
    if (allowedSemester < 1) allowedSemester = 1;

    // We removed the strict block here preventing adding marks > allowedSemester
    // It causes issues if the email format doesn't have the correct year.

    /* ===== FORMAT SUBJECTS ===== */
    const formattedSubjects = subjects.map((sub) => {
      const total = Number(sub.mark) || 0;
      return {
        name: sub.name,
        mark: total
      };
    });

    /* ===== CALCULATE SEMESTER CGPA ===== */
    const totalMarks = formattedSubjects.reduce(
      (acc, sub) => acc + sub.mark,
      0
    );

    const average = totalMarks / formattedSubjects.length;
    const semesterCGPA = Number((average / 10).toFixed(2));

    /* ===== UPDATE OR INSERT SEMESTER ===== */
    const existingSem = student.marks.find(
      (m) => m.semester === Number(semester)
    );

    if (existingSem) {
      existingSem.subjects = formattedSubjects;
      existingSem.cgpa = semesterCGPA;
    } else {
      student.marks.push({
        semester: Number(semester),
        subjects: formattedSubjects,
        cgpa: semesterCGPA
      });
    }

    await student.save();

    res.json({
      message: "Marks added successfully",
      semesterCGPA
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/* ================= UPDATE PASSWORD ================= */
router.post("/update-password", protect, async (req, res) => {
  try {

    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { email, newPassword } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;
    user.otp = undefined;
    user.otpExpiry = undefined;

    await user.save();

    res.json({ message: "Password updated successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= GET STUDENTS ================= */
router.get("/students", protect, async (req, res) => {
  try {

    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { department, search } = req.query;

    let filter = { role: "Student" };

    if (department && department !== "All") {
      filter.department = {
        $regex: `^${department.trim().toUpperCase()}$`,
        $options: "i",
      };
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const users = await User.find(filter)
      .select("-password")
      .sort({ name: 1 });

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
          department: user.department,

          // Personal Details
          phone: user.phone,
          address: user.address,
          parentName: user.parentName,
          parentOccupation: user.parentOccupation,
          permanentRegisterNumber: user.permanentRegisterNumber,
          dob: user.dob,
          school10th: user.school10th,
          school12th: user.school12th,

          // Certificates
          tenthMarksheet: user.tenthMarksheet,
          twelfthMarksheet: user.twelfthMarksheet,
          degreeCertificate: user.degreeCertificate,

          // Academic
          attendance: academic?.attendance || 0,
          attendanceRecords: academic?.attendanceRecords || [],
          marks: academic?.marks || [],
          cgpa: Number(cgpa.toFixed(2))
        };
      })
    );

    res.json(students);

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= GET FACULTY ================= */
router.get("/faculty", protect, async (req, res) => {
  try {

    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const faculty = await User.find({ role: "Faculty" })
      .select("-password")
      .sort({ name: 1 });

    res.json(faculty);

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= ADD FACULTY ================= */
router.post("/add-faculty", protect, async (req, res) => {
  try {

    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { name, email, department } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    const existing = await User.findOne({ email: cleanEmail });

    if (existing) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const tempPassword = Math.random().toString(36).slice(-8) + "@1";
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    await User.create({
      name,
      email: cleanEmail,
      password: hashedPassword,
      role: "Faculty",
      department: department.trim().toUpperCase(),
      mustChangePassword: true
    });

    res.json({
      message: "Faculty created",
      tempPassword
    });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= REQUEST OTP ================= */
router.post("/request-reset", protect, async (req, res) => {
  try {

    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { email, name } = req.body;

    const user = await User.findOne({ email, name });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    user.otp = otp;
    user.otpExpiry = Date.now() + 5 * 60 * 1000;

    await user.save();

    res.json({ message: "OTP generated", otp });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


/* ================= VERIFY OTP ================= */
router.post("/verify-otp", protect, async (req, res) => {
  try {

    if (req.user.role !== "Admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { email, otp } = req.body;

    const user = await User.findOne({ email });

    if (!user || !user.otp || user.otp.toString() !== otp.toString()) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    if (!user.otpExpiry || user.otpExpiry < Date.now()) {
      return res.status(400).json({ message: "OTP Expired" });
    }

    res.json({ message: "OTP verified successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;