import 'dotenv/config';
import { openDatabase } from './client';

const { sqlite } = openDatabase();
console.log('Đã áp dụng migration cho', process.env.DATABASE_PATH ?? 'data/chu-nhiem.db');
sqlite.close();
