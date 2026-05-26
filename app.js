import express from 'express';
import dotenv from 'dotenv';
import ingestionRoutes from './routes/ingestionRoutes.js';

dotenv.config();

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'Transaction Reconciliation Engine is running' });
});

app.use('/api', ingestionRoutes);

export default app;
