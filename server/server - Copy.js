const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config();

// Database connection
const connectDB = require('./config/db');

// Route imports
const uploadRoutes = require('./routes/uploadRoutes');
const chatRoutes = require('./routes/chatRoutes');
const eligibilityRoutes = require('./routes/eligibilityRoutes');
const sessionRoutes = require('./routes/sessionRoutes');
const authRoutes = require('./routes/authRoutes');
const fraudRoutes = require('./routes/fraudRoutes');

// Middleware imports
const errorHandler = require('./middleware/errorHandler');

// Initialize Express app
const app = express();

// ---------------------
// Global Middleware
// ---------------------
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ---------------------
// API Routes
// ---------------------
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Insurance Claim Pro API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/upload-policy', uploadRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/eligibility-check', eligibilityRoutes);
app.use('/api/session', sessionRoutes);
app.use('/api/fraud', fraudRoutes);

// ---------------------
// Error Handling
// ---------------------
app.use(errorHandler);

// ---------------------
// Start Server
// ---------------------
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();

module.exports = app;
