const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function resetAdminPasswords() {
  await mongoose.connect('mongodb://127.0.0.1:27017/academic_ai_system');
  const User = require('./models/User');
  
  const admins = await User.find({ role: "Admin" });
  if (admins.length === 0) {
    console.log("No admins found!");
    process.exit(1);
  }

  const hashedPassword = await bcrypt.hash("admin123", 10);
  for (const admin of admins) {
    admin.password = hashedPassword;
    await admin.save();
    console.log(`Reset password for ${admin.email} to 'admin123'`);
  }

  process.exit(0);
}

resetAdminPasswords().catch(console.error);
