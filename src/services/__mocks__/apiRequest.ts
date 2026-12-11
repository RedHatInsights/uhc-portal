import axios from './axiosMock';

export const authInterceptor = () => axios;
export const getAPIRequest = jest.fn(() => axios);

export default axios;
