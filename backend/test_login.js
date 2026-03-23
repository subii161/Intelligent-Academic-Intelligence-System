const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function debugLogin() {
  await mongoose.connect('mongodb://127.0.0.1:27017/academic_ai_system');
  const User = require('./models/User');

  // simulate creation
  const passwordInput = "subit123!";
  const hashedPassword = await bcrypt.hash(passwordInput, 10);
  console.log("Hashed password during creation:", hashedPassword);

  // simulate login comparison exactly like authRoutes.js
  const isMatch = await bcrypt.compare(passwordInput, hashedPassword);
  console.log("Match during login check? ", isMatch);
  
  // Let's create an actual fetch request to the server?
  
  process.exit(0);
}

debugLogin().catch(console.error);
