const passwordLoginFixtures = new Map([
  ['batavia-utilities', { taskId: 'batavia-email-login-v1', label: 'City of Batavia', identity: 'email', entryPath: '/paymentus/login' }],
  ['greater-minnesota-gas', { taskId: 'gmg-username-login-v1', label: 'Greater Minnesota Gas', identity: 'username', entryPath: '/RP_Default.aspx', fallback: 'starnik' }],
  ['onswc', { taskId: 'onswc-username-login-v1', label: 'ONSWC', identity: 'username', entryPath: '/RP_Default.aspx', fallback: 'starnik' }],
  ['inframark', { taskId: 'inframark-username-login-v1', label: 'Inframark', identity: 'username', entryPath: '/RP_Default.aspx', fallback: 'starnik' }],
  ['lockwood', { taskId: 'lockwood-username-login-v1', label: 'City of Lockwood', identity: 'cusiUsername', entryPath: '/Account/Login', fallback: 'cusi' }],
  ['chase-cards', { taskId: 'chase-email-login-v1', label: 'Chase Credit Cards', identity: 'username', entryPath: '/logon' }],
  ['chase-billpay', { taskId: 'chase-billpay-email-login-v1', label: 'Chase Bill Pay', identity: 'username', entryPath: '/web/auth/logon' }],
  ['vericom-telecom', { taskId: 'vericom-email-login-v1', label: 'VeriCom Fiber & Home Internet', identity: 'username', entryPath: '/signin' }],
  ['metro-grid-utility', { taskId: 'metro-email-login-v1', label: 'MetroGrid Electric and Water', identity: 'username', entryPath: '/login' }],
  ['clearview-pharmacy', { taskId: 'clearview-email-login-v1', label: 'ClearView Pharmacy', identity: 'username', entryPath: '/signin' }],
]);

export const passwordLoginFixture = (siteId) => passwordLoginFixtures.get(siteId);
