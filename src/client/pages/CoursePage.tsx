import CourseSemester from "@/components/CourseSemester";
import FormSearchBar from "@/components/FormSearchBar";
import PDFViewer from "@/components/PDFViewer";
import { useAuth } from "@/contexts/AuthContext";
import { authFetch, courseQuery, queryClient } from "@/util/api";
import { addToasts } from "@/util/feedback";
import { Box, Button, Container, Group, Modal, Stack, Title } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useDisclosure } from "@mantine/hooks";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { formatCourseCode, parseCourseCodeFromURL } from "~/textFormatting";
import { catalogCodeRegex, SyllabusData } from "~/types";

const CoursePage = () => {
  const [selectedSyllabus, setSelectedSyllabus] = useState<SyllabusData | undefined>(undefined);
  const [pdfOpened, { open: openPDF, close: closePDF }] = useDisclosure(false);
  const [adminOpened, { open: openAdmin, close: closeAdmin }] = useDisclosure(false);
  const { courseCode } = useParams<{ courseCode: string }>();
  const requestCourseCode = parseCourseCodeFromURL(courseCode!);
  const { isAdmin } = useAuth();

  const { data, isLoading, isError } = useQuery({
    ...courseQuery(requestCourseCode!),
    enabled: !!requestCourseCode,
  });

  function openPDFModal(syllabus: SyllabusData) {
    setSelectedSyllabus(syllabus);
    openPDF();
  }

  const adminForm = useForm({
    mode: "controlled",
    initialValues: {
      aliases: "",
    },
    validate: {
      aliases: (value: string) => {
        if (!data) return "Course data not loaded yet";
        const splitValues = value.split(",").map((alias) => alias.trim());
        if (splitValues.length > 10) {
          return "Too many aliases provided";
        }

        const mainCode = formatCourseCode(data.code);
        const includesMainCode = splitValues.some((alias) => {
          return formatCourseCode(alias) === mainCode;
        });
        if (includesMainCode) {
          return "Aliases cannot include the main catalog code";
        }

        const valid = splitValues.every((alias) => {
          return catalogCodeRegex.test(alias);
        });
        return valid ? null : "Enter valid catalog codes separated by commas";
      },
    },
  });

  const addAliasMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const res = await authFetch("/course/addAliases", { method: "POST", body: data });
      return res;
    },

    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["course"],
      });
    },
  });

  const handleSubmit = (values: typeof adminForm.values) => {
    if (!data) return;

    const formData = new FormData();
    formData.append("courseID", data.id);
    values.aliases
      .split(",")
      .forEach((alias) => formData.append("aliases[]", formatCourseCode(alias)));

    addToasts(
      addAliasMutation.mutateAsync(formData, {
        onSuccess: () => {
          closeAdmin();
          adminForm.reset();
        },
      }),
    );
  };

  useEffect(() => {
    if (!data) return;
    document.title = `${data.code}: ${data.name} | Syllabus Station`;
    return () => {
      document.title = "Syllabus Station";
    };
  }, [data]);

  return (
    <Container className="course" p="md" w="100%">
      <PDFViewer opened={pdfOpened} close={closePDF} syllabus={selectedSyllabus} />
      {!isLoading && isError && (
        <Title order={3} ta="center" mb="xl">
          Unable to load this course. Please try again later.
        </Title>
      )}

      {!isLoading && !isError && data === null && (
        <>
          <Title order={2} ta="center" mb="xl">
            Error 404 <br />
          </Title>
          <Title order={3} ta="center" mt="xl">
            No course with catalog code '{requestCourseCode}' has been recorded. <br />
            Please check the URL to make sure you entered the correct value, or use the search bar
            to find the course you're looking for.
          </Title>
        </>
      )}

      {!isLoading && !isError && data && (
        <>
          <Box mt="md" mb="xl" ta="center">
            <Title order={1}>
              <b style={{ color: "var(--cwrublue)" }}>{formatCourseCode(data.code)}</b>: {data.name}
            </Title>
            {data.aliases.length > 1 && (
              <Title order={4} mt="xs">
                Cross-listed as:{" "}
                {data.aliases
                  .map((alias) => formatCourseCode(alias))
                  .filter((alias) => alias !== data.code)
                  .sort((a, b) => a.localeCompare(b))
                  .join(", ")}
              </Title>
            )}
          </Box>
          <Stack w="100%" gap="xs">
            {data.semesters.every((semester) => semester.syllabi.length === 0) ? (
              <Title order={3} ta="center">
                No syllabi have been uploaded for this course yet.
              </Title>
            ) : (
              data.semesters.map((semester) => (
                <CourseSemester
                  key={semester.semester}
                  semester={semester.semester}
                  syllabi={semester.syllabi}
                  openPDFModal={openPDFModal}
                />
              ))
            )}
          </Stack>
        </>
      )}
      {isAdmin && (
        <>
          <Modal
            opened={adminOpened}
            onClose={closeAdmin}
            withCloseButton={true}
            title="Add Aliases"
            centered
          >
            <Box component="form" onSubmit={adminForm.onSubmit(handleSubmit)}>
              <FormSearchBar
                label="Aliases"
                placeholder="CSDS 132, ECSE 132, ..."
                value={adminForm.values.aliases}
                onChange={(value) => {
                  adminForm.setFieldValue("aliases", value);
                }}
                error={adminForm.errors.aliases}
                searchEnabled={false}
                required
              />
              <Group justify="flex-end" mt="md" fz={14}>
                <Button type="submit" loading={addAliasMutation.isPending}>
                  Submit
                </Button>
              </Group>
            </Box>
          </Modal>
          <Group justify="flex-end" mt="xs">
            <Button bg="var(--cwrutrueblue)" onClick={openAdmin}>
              Add Aliases
            </Button>
          </Group>
        </>
      )}
    </Container>
  );
};

export default CoursePage;
function parseCourseTitle(courseID: any) {
  throw new Error("Function not implemented.");
}
