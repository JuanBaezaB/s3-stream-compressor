import 'dotenv/config';
import express, { Request, Response } from 'express';
import env from './config/env.js';
import { CompressRequest } from './dto/compress-request.dto.js';
import { handler } from './index.js';
import { LoggerService } from './logger/logger.service.js';

const loggerService = new LoggerService(env);

const app = express();
app.use(express.json());

app.post('/zip', async (req: Request<CompressRequest>, res: Response) => {
  try {
    const result: CompressRequest = await handler(req.body);
    res.status(200).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT;
app.listen(PORT, () => {
  loggerService.info(`Lambda local server running on http://localhost:${PORT}`);
});
