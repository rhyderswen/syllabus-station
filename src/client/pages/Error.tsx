import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/util/api";
import { Box, Stack, Title } from "@mantine/core";
import { isRouteErrorResponse, Link, Navigate, useRouteError } from "react-router";

export default function ErrorPage() {
  const error = useRouteError();
  const { isBanned } = useAuth();
  console.log(error);

  // Handle route errors with status codes
  if (isRouteErrorResponse(error)) {
    return (
      <Stack className="errorPage" align="center" p="xl" ta="center">
        <Title order={1}>Error {error.status}</Title>
        {error.status === 404 ? <>Page not found.</> : <>{error.statusText || error.data}</>}
        <Link to="/">Go Home</Link>
      </Stack>
    );
  }

  // ApiError thrown
  if (error instanceof ApiError) {
    if (error.status === 401 && isBanned) {
      return <Navigate to="/" replace={true} />;
    }

    return (
      <Stack className="errorPage" align="center" p="xl" ta="center">
        <Title order={1}>Error {error.status}</Title>
        {error.status === 401 ? (
          <Box>
            Only logged in users can access this page. In order to view and upload syllabi, you must{" "}
            <Link to={`/login?returnTo=${encodeURIComponent(location.pathname)}`} target="_parent">
              sign in
            </Link>{" "}
            with your CWRU account.
          </Box>
        ) : (
          <>{error.message}</>
        )}

        {error.message === "Course not found." &&
          " You can fix this by uploading a syllabus for this course! Click the button in the top right to do so."}
        <Link to="/">Go Home</Link>
      </Stack>
    );
  }

  // JS errors
  if (error instanceof Error) {
    return (
      <Stack className="errorPage" align="center" p="xl" ta="center">
        <Title order={1}>Oops! Something went wrong.</Title>
        {error.message}
        <Link to="/">Go Home</Link>
      </Stack>
    );
  }

  // Fallback for unexpected errors
  return (
    <Stack className="errorPage" align="center" p="xl" ta="center">
      <Title order={1}>Oops! Something went wrong.</Title>
      <Link to="/">Go Home</Link>
    </Stack>
  );
}
