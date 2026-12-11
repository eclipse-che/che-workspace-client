# Workspace client

This is a client for workspace REST API and workspace master JSON-RPC API interactions.

## Examples

### REST API client

```typescript
import WorkspaceClient from '@eclipse-che/workspace-client';

const restApiClient = WorkspaceClient.getRestApi();
// get list of workspaces
const promise = restApiClient.getAll();
promise.then((workspaces) => {
    // process workspaces here
});
```

## Configuring the REST API client

`getRestApi()` accepts an `IRestAPIConfig`:

| Option           | Description                                                                 |
| ---------------- | --------------------------------------------------------------------------- |
| `baseUrl`        | API base URL. Defaults to `/api`. A trailing `/` is stripped.                 |
| `headers`        | Static headers applied to every request this client makes.                    |
| `userToken`      | Sent as `Authorization: Bearer <token>`. Takes precedence over `machineToken`. |
| `machineToken`   | Sent as `Authorization: Bearer <token>` when `userToken` is not set.          |
| `loggingEnabled` | Logs each request and response to the console.                                |
| `ssCrtPath`      | Node only. Path to a self-signed certificate.                                 |
| `publicCrtPath`  | Node only. Directory of `.crt` public certificates.                           |

### The client owns its axios instance

Every `getRestApi()` call builds its own axios instance with `axios.create()`, and the
credentials and headers you pass are written to that instance only. They are never written
to the global `axios` singleton, so a token given to this client is not attached to requests
that your application or its other dependencies make to unrelated origins.

Two consequences for consumers:

- **Interceptors registered on the global `axios` object do not run for Che traffic.**
  Instances created with `axios.create()` get their own interceptor chain.
- **`axios.defaults` are read once, at client creation.** `axios.create()` merges
  `axios.defaults` into the new instance, so defaults already set when you call
  `getRestApi()` are inherited. Mutating `axios.defaults` afterwards has no effect on
  clients that already exist.

There is deliberately no hook for attaching your own interceptors: `Resources` keeps its
axios instance private and `IRemoteAPI` exposes no transport.

### Refreshing credentials

Because a client's token is fixed at creation, the supported way to react to an expired
token is to **create a new client with the new token** and retry through it. Note that the
HTTP status lives on `error.response.status`; `RequestError.status` is derived from the
axios error *code* and is usually absent for an HTTP error response.

```typescript
import WorkspaceClient, { IRemoteAPI, IRequestError } from '@eclipse-che/workspace-client';

const baseConfig = { baseUrl: '/api' };
let restApiClient = WorkspaceClient.getRestApi({ ...baseConfig, userToken: token });

async function withFreshToken<T>(request: (api: IRemoteAPI) => Promise<T>): Promise<T> {
  try {
    return await request(restApiClient);
  } catch (e) {
    const error = e as IRequestError;
    if (error.response?.status !== 401) {
      throw error;
    }
    // obtain a new token however your application does it
    const userToken = await refreshToken();
    restApiClient = WorkspaceClient.getRestApi({ ...baseConfig, userToken });
    return request(restApiClient);
  }
}

const workspaces = await withFreshToken(api => api.getAll());
```

Discarding the previous client is cheap — it holds no connection state of its own.

### Testing against the client

Assert on the instance returned by `axios.create()` rather than on `axios.request`:

```typescript
const axiosInstance = { request: jest.fn(), /* ... */ };
(axios.create as jest.Mock).mockReturnValue(axiosInstance);

const restApiClient = WorkspaceClient.getRestApi();
await restApiClient.getAll();

expect(axiosInstance.request).toHaveBeenCalledTimes(1);
```

### JSON-RPC API client

```typescript
import WorkspaceClient from '@eclipse-che/workspace-client';

const entryPoint = '/api/workspace';
const masterApiClient = WorkspaceClient.getJsonRpcApi(entryPoint);
const connectionPromise = masterApiClient.connect(entryPoint);
// get client ID
connectionPromise.then(() => {
    const clientId = masterApiClient.getClientId();
});
const statusChangeHandler = message => {
    const status = message.status;
};
// subscribe to workspace status changes
masterApiClient.subscribeWorkspaceStatus('workspace-id', statusChangeHandler);
```
## License

EPL-2
