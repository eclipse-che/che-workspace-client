/*
 * Copyright (c) 2018-2021 Red Hat, Inc.
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Red Hat, Inc. - initial API and implementation
 */

import { IRemoteAPI, RequestError } from '../src';
import WorkspaceClient from '../src';
import * as mockAxios from 'axios';

const axios = mockAxios as any;

function createAxiosInstanceMock() {
  return {
    request: jest.fn(),
    defaults: { headers: { common: {} as { [key: string]: string } } },
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  };
}

describe('RestAPI >', () => {
  let restApi: IRemoteAPI;
  let axiosInstance: ReturnType<typeof createAxiosInstanceMock>;

  beforeEach(() => {
    jest.resetAllMocks();
    axiosInstance = createAxiosInstanceMock();
    axios.create.mockReturnValue(axiosInstance);
    restApi = WorkspaceClient.getRestApi();
  });

  afterEach(() => {
    // no-op
  });

  describe('credential scoping >', () => {
    it('should never hand out the global axios singleton', () => {
      WorkspaceClient.getRestApi({ userToken: 'user-token' });
      expect(axios.create).toHaveBeenCalled();
    });

    it('should keep userToken off the global axios defaults', () => {
      WorkspaceClient.getRestApi({ userToken: 'user-token' });

      expect(axiosInstance.defaults.headers.common['Authorization']).toEqual('Bearer user-token');
      expect(axios.defaults?.headers?.common?.['Authorization']).toBeUndefined();
    });

    it('should keep machineToken off the global axios defaults', () => {
      WorkspaceClient.getRestApi({ machineToken: 'machine-token' });

      expect(axiosInstance.defaults.headers.common['Authorization']).toEqual(
        'Bearer machine-token',
      );
      expect(axios.defaults?.headers?.common?.['Authorization']).toBeUndefined();
    });

    it('should keep custom headers off the global axios defaults', () => {
      WorkspaceClient.getRestApi({ headers: { 'X-Custom': 'secret' } });

      expect(axiosInstance.defaults.headers.common['X-Custom']).toEqual('secret');
      expect(axios.defaults?.headers?.common?.['X-Custom']).toBeUndefined();
    });

    it('should not leak one caller credentials into another client', () => {
      WorkspaceClient.getRestApi({ userToken: 'first-token' });

      const secondInstance = createAxiosInstanceMock();
      axios.create.mockReturnValue(secondInstance);
      axios.create.mockClear();
      WorkspaceClient.getRestApi();

      expect(axios.create).toHaveBeenCalledTimes(1);
      expect(secondInstance.defaults.headers.common['Authorization']).toBeUndefined();
      expect(axios.defaults?.headers?.common?.['Authorization']).toBeUndefined();
    });
  });

  describe('log interceptor scoping >', () => {
    it('should scope log interceptors to the created instance', () => {
      WorkspaceClient.getRestApi({ loggingEnabled: true });

      expect(axiosInstance.interceptors.request.use).toHaveBeenCalledTimes(1);
      expect(axiosInstance.interceptors.response.use).toHaveBeenCalledTimes(1);
      expect(axios.interceptors.request.use).not.toHaveBeenCalled();
      expect(axios.interceptors.response.use).not.toHaveBeenCalled();
    });

    it('should not attach log interceptors when logging is disabled', () => {
      WorkspaceClient.getRestApi();

      expect(axiosInstance.interceptors.request.use).not.toHaveBeenCalled();
      expect(axiosInstance.interceptors.response.use).not.toHaveBeenCalled();
    });

    it('should not accumulate log interceptors across clients', () => {
      WorkspaceClient.getRestApi({ loggingEnabled: true });

      const secondInstance = createAxiosInstanceMock();
      axios.create.mockReturnValue(secondInstance);
      WorkspaceClient.getRestApi({ loggingEnabled: true });

      // each client gets exactly one pair, on its own instance
      expect(axiosInstance.interceptors.request.use).toHaveBeenCalledTimes(1);
      expect(axiosInstance.interceptors.response.use).toHaveBeenCalledTimes(1);
      expect(secondInstance.interceptors.request.use).toHaveBeenCalledTimes(1);
      expect(secondInstance.interceptors.response.use).toHaveBeenCalledTimes(1);
      // and the singleton count does not grow
      expect(axios.interceptors.request.use).not.toHaveBeenCalled();
      expect(axios.interceptors.response.use).not.toHaveBeenCalled();
    });
  });

  it('dummy test', async () => {
    axiosInstance.request.mockImplementationOnce(() =>
      Promise.resolve({
        status: 200,
        data: 'Hello',
      }),
    );
    await restApi.getAll();
    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'GET',
      url: '/workspace',
    });
  });

  it('should receive all user preferences', async () => {
    axiosInstance.request.mockImplementationOnce(() =>
      Promise.resolve({
        status: 200,
        data: { key1: 'value', key2: 5 },
      }),
    );
    const preferences = await restApi.getUserPreferences();

    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'GET',
      url: '/preferences',
    });
    expect(preferences).toBeDefined();
    expect(preferences).toHaveProperty('key1');
    expect(preferences).toHaveProperty('key2');
    expect(preferences).not.toHaveProperty('key3');
    expect(preferences.key1).toBe('value');
    expect(preferences.key2).toBe(5);
  });

  it('should returns list of kubernetes namespace', async () => {
    const kubernetesNamespaces = [
      { name: 'che-che', attributes: { phase: 'Active', default: 'true' } },
    ];
    axiosInstance.request.mockImplementationOnce(() =>
      Promise.resolve({ status: 200, data: kubernetesNamespaces }),
    );
    const namespaces = await restApi.getKubernetesNamespace();

    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'GET',
      url: `/kubernetes/namespace`,
    });
    expect(namespaces).toBe(kubernetesNamespaces);
  });

  it('should returns kubernetes namespace', async () => {
    const kubernetesNamespace = {
      name: 'che-che',
      attributes: { phase: 'Active', default: 'true' },
    };
    axiosInstance.request.mockImplementationOnce(() =>
      Promise.resolve({ status: 200, data: kubernetesNamespace }),
    );
    const namespace = await restApi.provisionKubernetesNamespace();

    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'POST',
      url: `/kubernetes/namespace/provision`,
    });
    expect(namespace).toBe(kubernetesNamespace);
  });

  it('should returns generic error message when status code is not found', async () => {
    const url = 'http://che.che';
    const axiosError = {
      config: {
        url: url,
      },
      message: 'test',
      name: 'test',
      isAxiosError: true,
      toJSON: () => {
        return {};
      },
    } as mockAxios.AxiosError;
    const requestError = new RequestError(axiosError);
    expect(requestError.message).toBe(`network issues occured while requesting "${url}".`);
  });

  it('should return che server message when set', async () => {
    const url = 'http://che.che';
    const axiosError = {
      config: {
        url: url,
      },
      response: {
        data: {
          message: 'sample response',
        },
      },
      message: 'test',
      name: 'test',
      code: '200',
      isAxiosError: true,
      toJSON: () => {
        return {};
      },
    } as mockAxios.AxiosError;
    const requestError = new RequestError(axiosError);
    expect(requestError.message).toEqual('sample response');
  });

  it('should return general error message when error is from che server', async () => {
    const url = 'http://che.che';
    const code = '200';
    const axiosError = {
      config: {
        url: url,
      },
      code: code,
      message: 'test',
      name: 'test',
      isAxiosError: true,
      toJSON: () => {
        return {};
      },
    } as mockAxios.AxiosError;
    const requestError = new RequestError(axiosError);
    expect(requestError.message).toBe(`"${code}" returned by "${url}"."`);
  });

  it('should returns current user profile', async () => {
    const userProfile = {
      attributes: {
        firstName: 'John',
        lastName: 'Doe',
        preferred_username: 'Johnny',
      },
      email: 'johndoe@test.com',
      userId: 'john-doe-id',
    };
    axiosInstance.request.mockImplementationOnce(() =>
      Promise.resolve({ status: 200, data: userProfile }),
    );
    const schema = await restApi.getCurrentUserProfile();

    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'GET',
      url: '/profile',
    });
    expect(schema).toBe(userProfile);
  });

  it('should returns a factory resolver', async () => {
    const url = 'http://test-location';
    const overrideParams = {
      'override.metadata.generateName': 'testPrefix',
    };
    axiosInstance.request.mockImplementationOnce(() => Promise.resolve({ status: 200, data: {} }));
    await restApi.getFactoryResolver(url, overrideParams);

    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'POST',
      url: '/factory/resolver/',
      data: Object.assign(overrideParams, { url }),
    });
  });

  it('should call refresh factory token', async () => {
    axiosInstance.request.mockImplementationOnce(() => Promise.resolve({ status: 200 }));
    await restApi.refreshFactoryOauthToken('http://test-location');

    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'POST',
      url: '/factory/token/refresh?url=http://test-location',
    });
  });

  it('should call refresh factory token', async () => {
    axiosInstance.request.mockImplementationOnce(() => Promise.resolve({ status: 200 }));
    await restApi.deleteOAuthToken('test_token_hgjhkvkjjhmbm');

    expect(axiosInstance.request).toHaveBeenCalledTimes(1);
    expect(axiosInstance.request).toHaveBeenCalledWith({
      baseURL: '/api',
      method: 'DELETE',
      url: '/oauth/token?oauth_provider=test_token_hgjhkvkjjhmbm',
    });
  });
});
