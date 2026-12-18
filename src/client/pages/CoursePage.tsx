import CourseSemester from "@/components/CourseSemester";
import FormSearchBar from "@/components/FormSearchBar";
import PDFViewer from "@/components/PDFViewer";
import { useAuth } from "@/contexts/AuthContext";
import { authFetch, courseQuery, queryClient } from "@/util/api";
import { addToasts } from "@/util/feedback";
import {
  ActionIcon,
  Affix,
  Box,
  Button,
  Container,
  Group,
  Modal,
  Stack,
  TagsInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useDisclosure, useMediaQuery } from "@mantine/hooks";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import {
  formatCourseCode,
  formatCourseCodeForURL,
  formatName,
  parseCourseCodeFromURL,
  parseCourseTitle,
} from "~/textFormatting";
import { catalogCodeRegex, SyllabusData } from "~/types";

const CoursePage = () => {
  const [selectedSyllabus, setSelectedSyllabus] = useState<SyllabusData | undefined>(undefined);
  const [pdfOpened, { open: openPDF, close: closePDF }] = useDisclosure(false);
  const [adminOpened, { open: openAdmin, close: closeAdmin }] = useDisclosure(false);
  const { courseCode } = useParams<{ courseCode: string }>();
  const requestCourseCode = parseCourseCodeFromURL(courseCode!);
  const { isAdmin } = useAuth();
  const isMobile = useMediaQuery("(max-width: 767px)");
  const navigate = useNavigate();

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
      courseTitle: "",
      aliases: [] as string[],
    },
    validate: {
      courseTitle: (value) => {
        if (!value) return null;
        if (!parseCourseTitle(value)) {
          return 'Enter a valid course title (ex: "CSDS 395: Senior Project in Computer Science")';
        }

        return null;
      },
      aliases: (value: string[]) => {
        if (value.length === 0) return null;
        if (!data) return "Course data not loaded yet";

        const mainCode = formatCourseCode(data.code);
        const includesMainCode = value.some((alias) => {
          return formatCourseCode(alias) === mainCode;
        });
        if (includesMainCode) {
          return "Aliases cannot include the main catalog code";
        }

        const valid = value.every((alias) => {
          return catalogCodeRegex.test(alias);
        });
        return valid ? null : "Enter valid catalog codes separated by commas";
      },
    },
  });

  function resetAdminForm(code: string, name: string) {
    const values = {
      courseTitle: `${formatCourseCode(code)}: ${name}`,
      aliases: [],
    };

    adminForm.setInitialValues(values);
    adminForm.setValues(values);
    adminForm.clearErrors();
  }

  const handleOpenAdmin = () => {
    if (!data) return;
    resetAdminForm(data.code, data.name);
    openAdmin();
  };

  const deleteCourseMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch(`/course/delete?courseID=${data?.id}`, { method: "DELETE" });
      return res;
    },

    onSuccess: () => {
      closeAdmin();
      void navigate("/", { replace: true });
      void queryClient.invalidateQueries({
        queryKey: ["course"],
      });
    },
  });

  const deleteAliasMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch(`/course/deleteAlias?catalogCode=${data?.code}`, {
        method: "DELETE",
      });
      return res;
    },

    onSuccess: () => {
      const toRedirectTo = data!.aliases[0] === data!.code ? data!.aliases[1] : data!.aliases[0];
      void navigate(`/course/${formatCourseCodeForURL(toRedirectTo)}`, { replace: true });
      void queryClient.invalidateQueries({
        queryKey: ["course"],
      });
      resetAdminForm(toRedirectTo, data!.name);
    },
  });

  function handleDeleteCourse() {
    if (!data) return;
    if (window.confirm("Are you sure you want to delete this course?")) {
      addToasts(deleteCourseMutation.mutateAsync());
    }
  }

  function handleDeleteAlias() {
    if (!data) return;
    if (window.confirm("Are you sure you want to delete this alias?")) {
      addToasts(deleteAliasMutation.mutateAsync());
    }
  }

  const changeNameMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const res = await authFetch("/course/changeName", { method: "PATCH", body: data });
      return res;
    },

    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["course"],
      });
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

    if (
      values.courseTitle.trim() !== `${formatCourseCode(data.code)}: ${data.name}` &&
      values.courseTitle.trim() !== ""
    ) {
      const titleData = new FormData();
      const parsedCourse = parseCourseTitle(values.courseTitle);
      const catalogCode = parsedCourse!.catalogCode;
      const title = formatName(parsedCourse!.title);

      titleData.append("courseID", data.id);
      titleData.append("catalogCode", catalogCode);
      titleData.append("title", title);
      titleData.append("aliasToChange", data.code);

      addToasts(
        changeNameMutation.mutateAsync(titleData, {
          onSuccess: () => {
            if (catalogCode !== data.code) {
              void navigate(`/course/${formatCourseCodeForURL(catalogCode)}`, { replace: true });
            }
          },
        }),
        "Submitting course name change...",
        "Course name changed successfully!",
      );
    }

    if (values.aliases.length !== 0) {
      const aliasData = new FormData();
      aliasData.append("courseID", data.id);
      values.aliases.forEach((alias) => aliasData.append("aliases[]", formatCourseCode(alias)));

      addToasts(
        addAliasMutation.mutateAsync(aliasData),
        "Submitting aliases...",
        "Aliases added successfully!",
      );
    }

    closeAdmin();
  };

  useEffect(() => {
    if (!data) return;
    document.title = `${data.code}: ${data.name} | Syllabus Station`;
    return () => {
      document.title = "Syllabus Station";
    };
  }, [data]);

  return (
    <Container className="course" p="md" w="100%" pos="relative">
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
            title="Edit Course"
            centered
            size={isMobile ? "100%" : "40vw"}
          >
            <Box component="form" onSubmit={adminForm.onSubmit(handleSubmit)}>
              <FormSearchBar
                label="Course Title"
                placeholder="Enter the course code and title"
                value={adminForm.values.courseTitle}
                onChange={(value) => {
                  adminForm.setFieldValue("courseTitle", value);
                }}
                error={adminForm.errors.courseTitle}
                searchEnabled={false}
              />
              <TagsInput
                label="Add Aliases"
                placeholder={adminForm.values.aliases.length === 0 ? "CSDS 132, ECSE 132, ..." : ""}
                value={adminForm.values.aliases}
                onChange={(value) => {
                  adminForm.setFieldValue("aliases", value);
                }}
                error={adminForm.errors.aliases}
                clearable
                clearButtonProps={{ size: "md" }}
                maxTags={10}
              />
              <Group justify="flex-end" mt="md" fz={14}>
                {(data?.aliases.length ?? 0) > 1 && (
                  <Button type="button" color="var(--danger)" onClick={handleDeleteAlias}>
                    Delete This Alias
                  </Button>
                )}
                <Button type="button" color="var(--danger)" onClick={handleDeleteCourse}>
                  Delete Course
                </Button>
                <Button type="submit" loading={addAliasMutation.isPending}>
                  Submit
                </Button>
              </Group>
            </Box>
          </Modal>
          <Affix position={{ top: 20, right: 15 }} pos="absolute" withinPortal={false}>
            <ActionIcon bg="var(--cwrutrueblue)" onClick={handleOpenAdmin} size="lg">
              <PencilSimpleIcon style={{ width: "70%", height: "70%" }} />
            </ActionIcon>
          </Affix>
        </>
      )}
    </Container>
  );
};

export default CoursePage;
