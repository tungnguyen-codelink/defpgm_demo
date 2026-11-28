const {client, database, container} = require('./cosmos.js');

async function main() {
  try {
    const itemId1 = 'a5868d39-b4c0-4ad7-b93e-b20c31176010';
    const itemId2 = '7033ab58-2003-453f-9d0f-319edf4c5b90';

    await doBusiness(itemId1);
    await doBusiness(itemId2);

    console.log('[main] Successfully processed both items');
  } catch (error) {
    console.error('[main] Error:', error);
  }
}

async function doBusiness(itemId) {
  const newStatus = await getNewStatus();
  await patchStatus(itemId, newStatus);
}

async function getNewStatus() {
  return 'status:okay';
  // return undefined;
  // throw new Error('[getNewStatus] Failed to get new status (simulated error)');
}

async function patchStatus(itemId, newStatus) {
  const partitionKey = itemId;
  const patchOperations = [
    {
      op: 'set',
      path: '/status',
      value: newStatus,
    },
  ];
  const response = await container
    .item(itemId, partitionKey)
    .patch(patchOperations);
  const updatedItem = response.resource;
  return updatedItem;
}

main();
