import { ApiError } from "@/util/api";
import { Stack, Title } from "@mantine/core";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";

export default function ErrorPage() {
  const error = useRouteError();
  console.log(error);

  // Handle route errors with status codes
  if (isRouteErrorResponse(error)) {
    return (
      <Stack className="errorPage" align="center" p="xl">
        <Title order={1}>
          {error.status} - {error.statusText || error.data}
        </Title>
        {error.status === 404 && <p>The resource you're looking for doesn't exist.</p>}
        <Link to="/">Go Home</Link>
      </Stack>
    );
  }

  // ApiError thrown
  if (error instanceof ApiError) {
    return (
      <Stack className="errorPage" align="center" p="xl">
        <Title order={1}>Error {error.status}</Title>
        {error.message}
        <Link to="/">Go Home</Link>
      </Stack>
    );
  }

  // JS errors
  if (error instanceof Error) {
    return (
      <Stack className="errorPage" align="center" p="xl">
        <Title order={1}>Oops! Something went wrong.</Title>
        {error.message}
        <Link to="/">Go Home</Link>
      </Stack>
    );
  }

  // Fallback for unexpected errors
  return (
    <Stack className="errorPage" align="center" p="xl">
      <Title order={1}>Oops! Something went wrong.</Title>
      <Link to="/">Go Home</Link>
    </Stack>
  );
}
