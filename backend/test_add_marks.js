const mongoose = require('mongoose');

async function debugAddMarks() {
  await mongoose.connect('mongodb://127.0.0.1:27017/academic_ai_system');
  const User = require('./models/User');
  
  const student = await User.findOne({ role: "Student" }).sort({ _id: -1 });
  if (!student) {
    console.log("No student found");
    process.exit(0);
  }

  const currentYear = new Date().getFullYear();
  const match = student.email.match(/\d{2}/);
  let joiningYear = currentYear;
  if (match) {
    joiningYear = 2000 + parseInt(match[0]);
  }
  let allowedSemester = (currentYear - joiningYear) * 2;
  if (allowedSemester > 8) allowedSemester = 8;
  if (allowedSemester < 1) allowedSemester = 1;

  console.log(`Student: ${student.email}`);
  console.log(`Allowed Semester: ${allowedSemester}`);

  process.exit(0);
}

debugAddMarks().catch(console.error);
