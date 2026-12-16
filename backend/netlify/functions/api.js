const serverless = require('serverless-http');
process.env.NODE_ENV = 'production';
const app = require('../../server');

exports.handler = serverless(app);
