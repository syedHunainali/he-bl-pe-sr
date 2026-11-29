import { connectLambda } from '@netlify/blobs';
import serverless from 'serverless-http';
import { app } from '../../server.js';

const serverlessHandler = serverless(app, {
  binary: ['image/*', 'font/*', 'application/octet-stream']
});

export const handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  if (event && event.blobs) {
    connectLambda(event);
  }
  return serverlessHandler(event, context);
};
