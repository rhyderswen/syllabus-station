import toast from "react-hot-toast";

export function addToasts(
  promise: Promise<any>,
  loadingMessage?: string,
  successMessage?: string,
  ignoreErrorCodes?: number[],
) {
  void toast.promise(promise, {
    loading: loadingMessage ?? "Submitting...",
    success: <b>{successMessage ?? "Success!"}</b>,
    error: (err) => {
      if (ignoreErrorCodes?.includes(err.status)) {
        return null;
      }
      return <b>Error: {err.message}</b>;
    },
  });
}
