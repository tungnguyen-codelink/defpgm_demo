const {CosmosClient} = require('@azure/cosmos');

const endpoint = process.env.COSMOS_DB_ENDPOINT || 'YOUR_COSMOS_DB_ENDPOINT';
const key = process.env.COSMOS_DB_KEY || 'YOUR_COSMOS_DB_KEY';
const client = new CosmosClient({endpoint, key});

const database = client.database('your-database');
const container = database.container('your-container');

module.exports = {
  client,
  database,
  container,
};
