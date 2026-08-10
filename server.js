const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected Successfully!'))
  .catch((err) => console.log('❌ MongoDB Connection Error:', err));

const DEFAULT_COURSES = ['Communication', 'CS Fundamentals', 'DEV', 'DSA', 'Extras', 'AI'];

// ====================== STUDY DATA SCHEMA ======================
const dailyStudySchema = new mongoose.Schema({
  email: { type: String, required: true },
  date: { type: String, required: true },
  coursesData: { type: mongoose.Schema.Types.Mixed, default: {} },
  completedTasks: { type: [String], default: [] },
  pendingTasks: { type: [String], default: [] }
}, { minimize: false });

dailyStudySchema.index({ email: 1, date: 1 }, { unique: true });

const StudyData = mongoose.model('StudyData', dailyStudySchema);

// ====================== USER SCHEMA ======================
const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  courses: {
    type: [String],
    default: DEFAULT_COURSES
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const User = mongoose.model('User', userSchema);

// ====================== STUDY DATA ROUTES ======================

app.get('/api/study-data', async (req, res) => {
  try {
    const { email } = req.query;
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    const data = await StudyData.find({ email: email });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Data fetch karne me error aayi' });
  }
});

app.post('/api/study-data', async (req, res) => {
  const { email, date, coursesData, completedTasks, pendingTasks } = req.body;
  if (!email || !date) {
    return res.status(400).json({ error: 'Email and date are required' });
  }
  try {
    const updateFields = {};
    if (coursesData !== undefined) updateFields.coursesData = coursesData;
    if (completedTasks !== undefined) updateFields.completedTasks = completedTasks;
    if (pendingTasks !== undefined) updateFields.pendingTasks = pendingTasks;

    const updatedData = await StudyData.findOneAndUpdate(
      { email: email, date: date },
      { $set: updateFields },
      { new: true, upsert: true }
    );
    res.json({ message: 'Data saved successfully!', data: updatedData });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Data save karne me error aayi' });
  }
});

app.delete('/api/study-data', async (req, res) => {
  const { email, date } = req.query;
  if (!email || !date) {
    return res.status(400).json({ error: 'Email and date are required' });
  }
  try {
    await StudyData.findOneAndDelete({ email: email, date: date });
    res.json({ message: 'Record deleted successfully!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Data delete karne me error aayi' });
  }
});

app.delete('/api/study-data/all', async (req, res) => {
  const { email } = req.query;
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }
  try {
    const result = await StudyData.deleteMany({ email: email });
    res.json({
      message: 'All study data deleted successfully!',
      deletedCount: result.deletedCount
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete all data' });
  }
});

// ====================== COURSES ROUTES ======================

app.get('/api/courses', async (req, res) => {
  try {
    const { email } = req.query;
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const courses = (user.courses && user.courses.length > 0)
      ? user.courses
      : DEFAULT_COURSES;

    res.json({ courses });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch courses' });
  }
});

app.put('/api/courses', async (req, res) => {
  try {
    const { email, courses } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    if (!Array.isArray(courses) || courses.length === 0) {
      return res.status(400).json({ error: 'Courses must be a non-empty array' });
    }

    const cleaned = courses
      .map(c => String(c).trim())
      .filter(c => c.length > 0);

    if (cleaned.length === 0) {
      return res.status(400).json({ error: 'At least one course is required' });
    }

    const user = await User.findOneAndUpdate(
      { email: email.toLowerCase() },
      { $set: { courses: cleaned } },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ message: 'Courses updated', courses: user.courses });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update courses' });
  }
});

// 🔴 NEW: Delete one course + remove its hours from all study days
app.delete('/api/courses', async (req, res) => {
  try {
    const { email, course } = req.body;

    if (!email || !course) {
      return res.status(400).json({ error: 'Email and course are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const currentCourses = user.courses && user.courses.length > 0
      ? user.courses
      : DEFAULT_COURSES;

    if (currentCourses.length <= 1) {
      return res.status(400).json({ error: 'At least one course is required' });
    }

    // Match course name (case-insensitive)
    const courseToDelete = currentCourses.find(
      (c) => c.toLowerCase() === String(course).trim().toLowerCase()
    );

    if (!courseToDelete) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // 1. Remove from user's course list
    user.courses = currentCourses.filter(
      (c) => c.toLowerCase() !== courseToDelete.toLowerCase()
    );
    await user.save();

    // 2. Remove this course key from every study day of this user
    const allDays = await StudyData.find({ email: email.toLowerCase() });

    for (const day of allDays) {
      if (day.coursesData && day.coursesData[courseToDelete] !== undefined) {
        const updated = { ...(day.coursesData || {}) };
        delete updated[courseToDelete];
        day.coursesData = updated;
        day.markModified('coursesData');
        await day.save();
      }
    }

    res.json({
      message: 'Course deleted and study data cleaned',
      courses: user.courses
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete course' });
  }
});

// ====================== AUTHENTICATION ROUTES ======================

app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      email: email.toLowerCase(),
      password: hashedPassword,
      courses: DEFAULT_COURSES
    });

    await newUser.save();

    const token = jwt.sign(
      { email: newUser.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'Registration successful',
      token,
      email: newUser.email,
      courses: newUser.courses
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ error: 'Email not registered. Please register first.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid password' });
    }

    const token = jwt.sign(
      { email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    const courses = (user.courses && user.courses.length > 0)
      ? user.courses
      : DEFAULT_COURSES;

    res.json({
      message: 'Login successful',
      token,
      email: user.email,
      courses
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

app.post('/api/auth/change-password', async (req, res) => {
  try {
    const { email, currentPassword, newPassword } = req.body;

    if (!email || !currentPassword || !newPassword) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ error: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

app.delete('/api/auth/delete-account', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    await User.findOneAndDelete({ email: email.toLowerCase() });
    await StudyData.deleteMany({ email: email.toLowerCase() });

    res.json({ message: 'Account deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

// ====================== SERVER ======================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});