const mongoose = require('mongoose');

async function debugAdminLogin() {
  await mongoose.connect('mongodb://127.0.0.1:27017/academic_ai_system');
  const User = require('./models/User');
  
  const admins = await User.find({ role: "Admin" });
  console.log("Admins in DB:", admins.map(a => ({ email: a.email, name: a.name })));

  process.exit(0);
}

debugAdminLogin().catch(console.error);
