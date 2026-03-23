const express = require("express");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const Message = require("../models/Message");

/* ================= SEND MESSAGE ================= */

router.post("/send", protect, async (req, res) => {

  try {

    const { receiverId, message } = req.body;

    const newMessage = new Message({
      sender: req.user._id,
      receiver: receiverId,
      message,
      read: false
    });

    await newMessage.save();

    res.json({ success: true });

  } catch (error) {

    res.status(500).json({ message: error.message });

  }

});


/* ================= GET CONVERSATIONS ================= */

router.get("/conversations", protect, async (req, res) => {

  try {

    const userId = req.user._id;

    const messages = await Message.find({
      $or: [
        { sender: userId },
        { receiver: userId }
      ]
    })
    .populate("sender", "name email")
    .populate("receiver", "name email")
    .sort({ createdAt: -1 });

    const conversations = {};

    messages.forEach((msg) => {

      const otherUser =
        msg.sender._id.toString() === userId.toString()
          ? msg.receiver
          : msg.sender;

      if (!conversations[otherUser._id]) {

        conversations[otherUser._id] = {
          _id: otherUser._id,
          name: otherUser.name,
          email: otherUser.email,
          lastMessage: msg.message,
          time: msg.createdAt
        };

      }

    });

    res.json(Object.values(conversations));

  } catch (error) {

    res.status(500).json({ message: error.message });

  }

});


/* ================= NOTIFICATION API ================= */

router.get("/notifications", protect, async (req, res) => {

  try {

    const userId = req.user._id;

    const latestMessage = await Message.findOne({
      receiver: userId,
      read: false
    })
    .populate("sender", "name")
    .sort({ createdAt: -1 });

    res.json(latestMessage);

  } catch (error) {

    res.status(500).json({ message: error.message });

  }

});

/* ================= GET ALL USERS FOR CHAT ================= */

const User = require("../models/User");

router.get("/users", protect, async (req, res) => {

  try {

    const users = await User.find({
      _id: { $ne: req.user._id }
    }).select("name email role");

    res.json(users);

  } catch (error) {

    res.status(500).json({ message: error.message });

  }

});

/* ================= GET CHAT ================= */

router.get("/:userId", protect, async (req, res) => {

  try {

    const messages = await Message.find({

      $or: [
        { sender: req.user._id, receiver: req.params.userId },
        { sender: req.params.userId, receiver: req.user._id }
      ]

    }).sort({ createdAt: 1 });

    /* MARK MESSAGES AS READ */

    await Message.updateMany(
      {
        sender: req.params.userId,
        receiver: req.user._id,
        read: false
      },
      { read: true }
    );

    res.json(messages);

  } catch (error) {

    res.status(500).json({ message: error.message });

  }

});


module.exports = router;