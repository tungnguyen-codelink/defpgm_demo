const {client, database, container} = require('./cosmos.js');

function errstr(err) {
  if (!err) {
    return 'Unknown error';
  }
  // These fields are often present in Cosmos SDK errors and can be useful for debugging or opening support tickets.
  // Intentionally avoid printing headers, diagnostics, and body to reduce noise in the logs.
  const META_KEYS = [
    'code',
    'substatus',
    'activityId',
    'requestCharge',
    'retryAfterInMs',
  ];
  const strs = [];
  let e = err;
  while (e) {
    let s = e.stack || e.message || e?.toString?.() || 'Unknown error';
    const meta = META_KEYS.filter((k) => e[k] !== undefined && e[k] !== null)
      .map((k) => `${k}=${e[k]}`)
      .join(', ');
    if (meta) {
      s += `\n    [meta] ${meta}`;
    }
    strs.push(s);
    e = e.cause;
  }
  return strs.join('\n');
}

async function tryCatch(f) {
  try {
    const data = await f();
    return {error: null, data};
  } catch (error) {
    return {error, data: null};
  }
}

function unwrap(rs, message) {
  if (rs.error) {
    throw new Error(`${message}`, {cause: rs.error});
  }
  return rs.data;
}

async function main() {
  const fmsg = (msg) => `[main] ${msg}`;

  const itemId1 = 'a5868d39-b4c0-4ad7-b93e-b20c31176010';
  const itemId2 = '7033ab58-2003-453f-9d0f-319edf4c5b90';

  let rs = await tryCatch(() => doBusiness(itemId1));
  if (rs.error) {
    console.error(
      fmsg('Failed to process item=' + itemId1) + '\n' + errstr(rs.error),
    );
    return;
  }

  rs = await tryCatch(() => doBusiness(itemId2));
  if (rs.error) {
    console.error(
      fmsg('Failed to process item=' + itemId2) + '\n' + errstr(rs.error),
    );
    return;
  }

  console.log(fmsg('Successfully processed both items'));
}

async function doBusiness(itemId) {
  const fmsg = (msg) => `[doBusiness] ${msg}`;

  let rs = await tryCatch(() => getNewStatus());
  const newStatus = unwrap(rs, fmsg('Failed to get new status'));

  rs = await tryCatch(() => patchStatus(itemId, newStatus));
  unwrap(rs, fmsg('Failed to patch status'));
}

async function getNewStatus() {
  return 'status:okay';
  // return undefined;
  // throw new Error('[getNewStatus] Failed to get new status (simulated error)');
}

async function patchStatus(itemId, newStatus) {
  const fmsg = (msg) => `[patchStatus] ${msg}`;

  if (!itemId || typeof itemId !== 'string') {
    throw new Error(
      fmsg('Item ID is required and must be a string, received: ' + itemId),
    );
  }

  if (!newStatus || typeof newStatus !== 'string') {
    throw new Error(
      fmsg('Value is required and must be a string, received: ' + newStatus),
    );
  }

  const partitionKey = itemId;
  const patchOperations = [
    {
      op: 'set',
      path: '/status',
      value: newStatus,
    },
  ];
  let rs = await tryCatch(() =>
    container.item(itemId, partitionKey).patch(patchOperations),
  );

  const response = unwrap(
    rs,
    fmsg(
      'CosmosDB failed to patch item ' +
        `itemId=${itemId}, ` +
        `newStatus=${newStatus}`,
    ),
  );

  if (!response || !response.resource) {
    throw new Error(
      fmsg(
        'No resource returned after CosmosDB patching, response: ' +
          `itemId=${itemId}, ` +
          `newStatus=${newStatus}, ` +
          'response=' +
          JSON.stringify(response),
      ),
    );
  }

  const updatedItem = response.resource;
  return updatedItem;
}

main();
