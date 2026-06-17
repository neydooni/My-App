'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// فهرست کانال‌های مجاز برای فراخوانی از رابط کاربری
const channels = [
  'auth:login',
  'users:list', 'users:create', 'users:changePassword', 'users:setActive', 'users:remove',
  'members:list', 'members:count', 'members:get', 'members:getByCode', 'members:create',
  'members:update', 'members:remove', 'members:profile', 'members:nextBarcode',
  'attendance:scan', 'attendance:manual', 'attendance:today', 'attendance:range',
  'attendance:stats', 'attendance:remove',
  'plans:list', 'plans:create', 'plans:update', 'plans:remove',
  'subs:create', 'subs:list', 'subs:setStatus', 'subs:expiring',
  'payments:create', 'payments:list', 'payments:remove',
  'expenses:create', 'expenses:list', 'expenses:remove',
  'finance:summary',
  'coaches:list', 'coaches:create', 'coaches:update', 'coaches:remove',
  'classes:list', 'classes:create', 'classes:update', 'classes:remove',
  'classes:enrollments', 'classes:enroll', 'classes:unenroll',
  'sms:templates', 'sms:createTemplate', 'sms:updateTemplate', 'sms:removeTemplate',
  'sms:queue', 'sms:render', 'sms:messages', 'sms:markSent', 'sms:markAllSent', 'sms:removeMessage',
  'reports:dashboard', 'reports:birthdays',
  'settings:getAll', 'settings:set',
  'backup:create', 'backup:restore', 'export:csv', 'files:saveMemberPhoto'
];

const api = {};
for (const ch of channels) {
  // تبدیل members:list به members.list نیست؛ از همان نام کانال استفاده می‌کنیم
  api[ch] = (...args) => ipcRenderer.invoke(ch, ...args);
}

contextBridge.exposeInMainWorld('api', {
  invoke: (channel, ...args) => {
    if (!channels.includes(channel)) {
      return Promise.reject(new Error('کانال نامعتبر: ' + channel));
    }
    return ipcRenderer.invoke(channel, ...args);
  }
});

contextBridge.exposeInMainWorld('appInfo', {
  platform: process.platform,
  versions: process.versions
});
