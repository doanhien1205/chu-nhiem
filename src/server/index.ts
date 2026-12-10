import { serve } from '@hono/node-server';
import { createApp } from './app';

const { app, ctx } = createApp();
serve({ fetch: app.fetch, port: ctx.config.port }, (info) => {
  console.log(`Sổ chủ nhiệm – API đang chạy tại http://localhost:${info.port}`);
  if (ctx.auth.requiresPassword()) console.log('Đăng nhập: đã bật mật khẩu.');
  else console.log('Chưa đặt mật khẩu (APP_PASSWORD) – nên đặt vì dữ liệu có SĐT phụ huynh.');
});
