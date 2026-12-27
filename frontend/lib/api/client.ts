import axios from "axios";

export const apiClient = axios.create({
  baseURL: "/api",
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

apiClient.interceptors.response.use(
  (response) => {
    const body = response.data;
    if (
      body &&
      typeof body === "object" &&
      "success" in body &&
      body.success === true &&
      "data" in body
    ) {
      return body.data;
    }
    return body;
  },
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const data = error.response?.data as
        | { message?: string; error?: { message?: string } }
        | undefined;
      const message =
        data?.error?.message ??
        data?.message ??
        "An unexpected error occurred";
      return Promise.reject(new Error(message));
    }
    if (error instanceof Error) {
      return Promise.reject(error);
    }
    return Promise.reject(new Error("An unexpected error occurred"));
  },
);
