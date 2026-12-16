const test = require('node:test');
const assert = require('node:assert/strict');
const { errorHandler } = require('../middleware/error.middleware');

test('file size limit errors return a 413 response with the import size limit', () => {
  let statusCode;
  let payload;
  const res = {
    headersSent: false,
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      payload = body;
      return this;
    },
  };

  errorHandler({ code: 'LIMIT_FILE_SIZE' }, {}, res, assert.fail);

  assert.equal(statusCode, 413);
  assert.deepEqual(payload, {
    success: false,
    message: 'Le fichier dépasse la taille maximale autorisée de 300 Mo.',
    error: 'FILE_TOO_LARGE',
  });
});
