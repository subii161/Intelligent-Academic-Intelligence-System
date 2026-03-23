const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function testAdminLogin() {
  await mongoose.connect('mongodb://127.0.0.1:27017/academic_ai_system');
  const User = require('./models/User');
  
  const admin = await User.findOne({ email: "admin1@gmail.com", role: "Admin" });
  if (!admin) {
    console.log("Admin not found.");
    process.exit(1);
  }

  // Common passwords
  const testPasswords = ["admin123", "password", "123456", "admin"];

  for (const pw of testPasswords) {
    const isMatch = await bcrypt.compare(pw, admin.password);
    console.log(`Checking password '${pw}': ${isMatch}`);
    if (isMatch) break;
  }

  process.exit(0);
}

testAdminLogin().catch(console.error);
