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

function main() {
  const fmsg = (msg) => `[main] ${msg}`;

  const itemId1 = 'a5868d39-b4c0-4ad7-b93e-b20c31176010';
  const itemId2 = '7033ab58-2003-453f-9d0f-319edf4c5b90';

  doBusiness(itemId1, function (err1) {
    if (err1) {
      console.error(
        fmsg('Failed to process item=' + itemId1) + '\n' + errstr(err1),
      );
    } else {
      doBusiness(itemId2, function (err2) {
        if (err2) {
          console.error(
            fmsg('Failed to process item=' + itemId2) + '\n' + errstr(err2),
          );
        } else {
          console.log(fmsg('Successfully processed both items'));
        }
      });
    }
  });
}

function doBusiness(itemId, callback) {
  const fmsg = (msg) => `[doBusiness] ${msg}`;

  getNewStatus().then(
    function (newStatus) {
      patchStatus(itemId, newStatus, function (err) {
        if (err) {
          callback(new Error(fmsg('Failed to patch status'), {cause: err}));
        } else {
          callback(null);
        }
      });
    },
    function (err) {
      callback(new Error(fmsg('Failed to get new status'), {cause: err}));
    },
  );
}

async function getNewStatus() {
  return 'status:okay';
  // return undefined;
  // throw new Error('[getNewStatus] Failed to get new status (simulated error)');
}

function patchStatus(itemId, newStatus, callback) {
  const fmsg = (msg) => `[patchStatus] ${msg}`;

  if (itemId && typeof itemId === 'string') {
    if (newStatus && typeof newStatus === 'string') {
      const partitionKey = itemId;
      const patchOperations = [
        {
          op: 'set',
          path: '/status',
          value: newStatus,
        },
      ];
      container
        .item(itemId, partitionKey)
        .patch(patchOperations)
        .then(
          function (response) {
            if (response && response.resource) {
              callback(null, response.resource);
            } else {
              callback(
                new Error(
                  fmsg(
                    'No resource returned after CosmosDB patching, response: ' +
                      `itemId=${itemId}, ` +
                      `newStatus=${newStatus}, ` +
                      'response=' +
                      JSON.stringify(response),
                  ),
                ),
              );
            }
          },
          function (err) {
            callback(
              new Error(
                fmsg(
                  'CosmosDB failed to patch item ' +
                    `itemId=${itemId}, ` +
                    `newStatus=${newStatus}`,
                ),
                {cause: err},
              ),
            );
          },
        );
    } else {
      callback(
        new Error(
          fmsg(
            'Value is required and must be a string, received: ' + newStatus,
          ),
        ),
      );
    }
  } else {
    callback(
      new Error(
        fmsg('Item ID is required and must be a string, received: ' + itemId),
      ),
    );
  }
}

main();
