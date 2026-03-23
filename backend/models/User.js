const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: String,
  email: {
    type: String,
    unique: true
  },
  password: String,
  role: {
    type: String,
    enum: ["Student", "Faculty", "Admin"],
    required: true
  },
  department: {
    type: String,
    required: function () {
      return this.role !== "Admin";
    }
  },
  mustChangePassword: {
    type: Boolean,
    default: false
  },
  phone: {
  type: String,
},

address: {
  type: String,
},

tenthMarksheet: {
  type: String,
},

twelfthMarksheet: {
  type: String,
},

degreeCertificate: {
  type: String,
},
parentName: {
  type: String,
},

parentOccupation: {
  type: String,
},

permanentRegisterNumber: {
  type: String,
},

dob: {
  type: Date,
},

school10th: {
  type: String,
},

school12th: {
  type: String,
},

  // ✅ NEW
  otp: String,
  otpExpiry: Date

});

module.exports = mongoose.model("User", userSchema);