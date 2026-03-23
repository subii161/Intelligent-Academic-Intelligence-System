const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

async function test() {
  await mongoose.connect('mongodb://127.0.0.1:27017/academic_ai_system');
  const User = require('./models/User');
  const Message = require('./models/Message');
  
  const users = await User.find().limit(2);

  if (users.length < 2) {
    console.log("Need at least 2 users");
    process.exit(1);
  }

  const receiver = users[0];
  const sender = users[1];

  // Insert unread message
  const msg = new Message({
    sender: sender._id,
    receiver: receiver._id,
    message: 'Test notification',
    read: false
  });
  await msg.save();

  const token = jwt.sign({ id: receiver._id, role: receiver.role }, 'secretkey', { expiresIn: '1d' });

  const notifRes = await fetch('http://localhost:5000/api/messages/notifications', {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!notifRes.ok) {
     const text = await notifRes.text();
     console.error('Server responded with:', notifRes.status, text);
  } else {
     const data = await notifRes.json();
     console.log('Notif data:', JSON.stringify(data, null, 2));
  }

  // Cleanup
  await Message.deleteOne({ _id: msg._id });
  process.exit(0);
}
test();
