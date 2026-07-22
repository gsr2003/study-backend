const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected Successfully!'))
  .catch((err) => console.log('❌ MongoDB Connection Error:', err));

// 🔴 NAYA SCHEMA: Isme completedTasks ka field add kiya hai
const dailyStudySchema = new mongoose.Schema({
  date: { type: String, required: true, unique: true },
  coursesData: { type: mongoose.Schema.Types.Mixed, default: {} },
  completedTasks: { type: [String], default: [] } 
}, { minimize: false }); 

const StudyData = mongoose.model('StudyData', dailyStudySchema);

// --- API ENDPOINTS --- //

app.get('/api/study-data', async (req, res) => {
  try {
    const data = await StudyData.find();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Data fetch karne me error aayi' });
  }
});

// 🔴 UPDATED POST ROUTE: Jo data aayega sirf usi ko update karega (Time ya Task)
app.post('/api/study-data', async (req, res) => {
  const { date, coursesData, completedTasks } = req.body;
  
  try {
    const updateFields = {};
    if (coursesData !== undefined) updateFields.coursesData = coursesData;
    if (completedTasks !== undefined) updateFields.completedTasks = completedTasks;

    const updatedData = await StudyData.findOneAndUpdate(
      { date: date },
      { $set: updateFields }, // $set use kiya taaki purana data delete na ho
      { new: true, upsert: true }
    );
    res.json({ message: 'Data saved successfully!', data: updatedData });
  } catch (err) {
    res.status(500).json({ error: 'Data save karne me error aayi' });
  }
});

app.delete('/api/study-data', async (req, res) => {
  const { date } = req.query;
  try {
    await StudyData.findOneAndDelete({ date: date });
    res.json({ message: 'Record deleted successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Data delete karne me error aayi' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});