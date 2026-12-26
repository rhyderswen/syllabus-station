import {
  ApiError,
  authFetch,
  courseQuery,
  courseSearchQuery,
  instructorSearchQuery,
  queryClient,
} from "@/util/api";
import { addToasts } from "@/util/feedback";
import {
  Box,
  Button,
  Group,
  Paper,
  Popover,
  Select,
  TagsInput,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { YearPickerInput } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { useDebouncedValue, useMediaQuery } from "@mantine/hooks";
import { FileIcon, UploadSimpleIcon, XIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useState } from "react";
import { useDropzone } from "react-dropzone";
import { useMatch } from "react-router";
import {
  formatCourseCode,
  formatName,
  parseCourseCodeFromURL,
  parseCourseTitle,
} from "~/textFormatting";
import { catalogCodeRegex } from "~/types";
import FormSearchBar from "./FormSearchBar";

interface SyllabusUploadProps {
  onClose: () => void;
}

const SyllabusUpload = ({ onClose }: SyllabusUploadProps) => {
  const isMobile = useMediaQuery("(max-width: 767px)");
  const currentSemester = dayjs().month() < 5 ? "Spring" : dayjs().month() < 7 ? "Summer" : "Fall";

  const urlCode = useMatch("/course/:courseCode")?.params.courseCode;
  const courseCode = urlCode ? (parseCourseCodeFromURL(urlCode) ?? "") : "";

  const { data: currentCourse } = useQuery({
    // Gets the current course if the user is on a course page (to autofill)
    ...courseQuery(courseCode),
    enabled: !!courseCode,
    staleTime: Infinity,
  });

  const form = useForm({
    mode: "controlled",
    initialValues: {
      courseID: currentCourse
        ? `${formatCourseCode(currentCourse.code)}: ${currentCourse.name}`
        : "",
      instructor: "",
      sem: currentSemester,
      year: dayjs().startOf("year").format("YYYY-MM-DD"),
      aliases: [] as string[],
      file: null as File | null,
    },

    validate: {
      courseID: (value) => {
        if (!value.trim()) {
          return "Enter a course title";
        }

        if (value.length > 150) {
          return "Course title cannot exceed 150 characters";
        }

        if (!parseCourseTitle(value)) {
          return 'Enter a valid course title (ex: "CSDS 395: Senior Project in Computer Science")';
        }

        return null;
      },
      instructor: (value) => {
        if (!value.trim()) {
          return "Enter an instructor";
        }

        if (value.length > 60) {
          return "Instructor name cannot exceed 60 characters";
        }

        return null;
      },
      sem: (value) => (value ? null : "Select a semester"),
      aliases: (value, values) => {
        if (value.length === 0) return null;
        if (value.length > 10) {
          return "Too many aliases provided";
        }

        const mainCode = parseCourseTitle(values.courseID)?.catalogCode;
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
      file: (value) => (value ? null : "Upload a syllabus"),
    },
  });

  const [selectedCourse, setSelectedCourse] = useState<{
    id: string;
    catalogCode: string;
    title: string;
  } | null>(
    currentCourse
      ? { id: currentCourse.id, catalogCode: currentCourse.code, title: currentCourse.name }
      : null,
  );

  const courseSearchValue = form.values.courseID.trim().replaceAll(":", "");

  const [debouncedCourseSearch] = useDebouncedValue(courseSearchValue, 300);

  const { data: courseOptions = [], isFetching: isCourseFetching } = useQuery({
    ...courseSearchQuery(debouncedCourseSearch),

    enabled: debouncedCourseSearch.length >= 1,

    select: (courses) =>
      courses.map((course) => {
        const courseTitle = `${formatCourseCode(course.catalogCode)}: ${course.title}`;

        return {
          value: courseTitle,
          label: courseTitle,
          catalogCode: course.catalogCode,
          courseID: course.id,
          title: course.title,
        };
      }),
  });

  const courseSearchPending = courseSearchValue !== debouncedCourseSearch || isCourseFetching;

  const instructorSearchValue = form.values.instructor.trim();

  const [debouncedInstructorSearch] = useDebouncedValue(instructorSearchValue, 300);

  const { data: instructorOptions = [], isFetching: isInstructorFetching } = useQuery({
    ...instructorSearchQuery(selectedCourse?.id ?? ""),

    enabled: selectedCourse !== null,

    select: (instructors) =>
      instructors.filter((instructor) =>
        instructor.label.toLowerCase().includes(debouncedInstructorSearch.toLowerCase()),
      ),
  });

  const instructorSearchPending =
    instructorSearchValue !== debouncedInstructorSearch || isInstructorFetching;

  const submitSyllabusMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const res = await authFetch("/syllabus/upload", { method: "POST", body: data });
      return res.json();
    },

    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["course"],
      });
    },

    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        if (error.message.startsWith("A course")) {
          form.setFieldError("courseID", error.message);
        } else if (error.message.startsWith("An alias")) {
          form.setFieldError("aliases", error.message);
        }
      }
    },
  });

  const handleSubmit = (values: typeof form.values) => {
    if (!values.file) {
      return;
    }

    let courseID: string;
    let catalogCode: string;
    let title: string;

    if (selectedCourse) {
      // If the course already exists and was selected through the dropdown
      courseID = selectedCourse.id;
      catalogCode = selectedCourse.catalogCode;
      title = selectedCourse.title;
    } else {
      // If the course doesn't exist and needs to be created, everything needs to be formatted appropriately
      const parsedCourse = parseCourseTitle(values.courseID);

      if (!parsedCourse) {
        form.setFieldError("courseID", "Enter a valid course title");
        return;
      }

      courseID = "NewCourse";
      catalogCode = parsedCourse.catalogCode;
      title = formatName(parsedCourse.title);
    }

    const year = dayjs(values.year).format("YYYY");
    const semester = `${values.sem} ${year}`;

    const data = new FormData();

    data.append("file", values.file);
    data.append("professor", formatName(values.instructor));
    data.append("semester", semester);
    data.append("courseID", courseID);
    data.append("catalogCode", catalogCode);
    data.append("title", title);
    values.aliases.forEach((alias) => data.append("aliases[]", formatCourseCode(alias)));

    addToasts(
      submitSyllabusMutation.mutateAsync(data, {
        onSuccess: () => {
          onClose();
          form.reset();
          setSelectedCourse(null);
        },
      }),
      undefined,
      undefined,
      [409],
    );
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      "application/pdf": [".pdf"],
    },
    maxFiles: 1,
    maxSize: 10 * 1024 * 1024, // 10 MB
    multiple: false,

    onDrop: (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        form.setFieldValue("file", acceptedFiles[0]);
        form.clearFieldError("file");
      }
    },

    onDropRejected: (rejections) => {
      const rejection = rejections[0]?.errors[0];

      if (rejection?.code === "file-too-large") {
        form.setFieldError("file", "The file must be 10 MB or smaller.");
      } else if (rejection?.code === "file-invalid-type") {
        form.setFieldError("file", "Please upload a PDF file.");
      } else {
        form.setFieldError("file", "Please select a valid file.");
      }
    },
  });

  return (
    <Box component="form" onSubmit={form.onSubmit(handleSubmit)}>
      <FormSearchBar
        label="Course Title"
        placeholder="Enter a Course"
        required
        value={form.values.courseID}
        onChange={(value) => {
          if (selectedCourse && value !== form.values.courseID) {
            form.setFieldValue("aliases", []);
            form.setFieldValue("instructor", "");
          }

          form.setFieldValue("courseID", value);
          setSelectedCourse(null);
        }}
        onSelect={(option) => {
          if (option.courseID && option.catalogCode && option.title) {
            setSelectedCourse({
              id: option.courseID,
              catalogCode: option.catalogCode,
              title: option.title,
            });
          }
        }}
        options={courseOptions}
        isLoading={courseSearchPending}
        error={form.errors.courseID}
        maxLength={150}
        data-autofocus
        dontOpenOnFirstFocus
      />

      {!selectedCourse && (
        <TagsInput
          label="Cross-Listed Catalog Codes (if applicable)"
          placeholder={form.values.aliases.length === 0 ? "CSDS 132, ECSE 132, ..." : ""}
          value={form.values.aliases}
          onChange={(value) => {
            form.setFieldValue("aliases", value);
          }}
          error={form.errors.aliases}
          clearable
          clearButtonProps={{ size: "md" }}
          maxTags={10}
        />
      )}

      <FormSearchBar
        label="Instructor Name"
        placeholder="Enter an Instructor's Name"
        required
        value={form.values.instructor}
        onChange={(value) => {
          form.setFieldValue("instructor", value);
        }}
        options={instructorOptions}
        isLoading={instructorSearchPending}
        searchEnabled={selectedCourse !== null}
        error={form.errors.instructor}
        maxLength={60}
        minSearchLength={0}
      />

      <Group grow align="flex-start">
        <Select
          label="Semester"
          placeholder="Select a Semester"
          data={["Spring", "Summer", "Fall"]}
          searchable
          required
          {...form.getInputProps("sem")}
        />

        <YearPickerInput
          label="Year"
          placeholder="Select a Year"
          required
          presets={[
            {
              value: dayjs().subtract(1, "year").startOf("year").format("YYYY-MM-DD"),
              label: "Last year",
            },
            {
              value: dayjs().startOf("year").format("YYYY-MM-DD"),
              label: "This year",
            },
            {
              value: dayjs().add(1, "year").startOf("year").format("YYYY-MM-DD"),
              label: "Next year",
            },
          ]}
          minDate={new Date(1826, 1)}
          maxDate={dayjs().add(1, "year").startOf("year").format("YYYY-MM-DD")}
          {...form.getInputProps("year")}
          styles={{
            input: {
              fontWeight: 400,
            },
          }}
        />
      </Group>

      <Box mt={4}>
        <Group justify="space-between" mb={4} gap={4}>
          <Text size="sm" fw={600}>
            Syllabus File{" "}
            <Text span c="red">
              *
            </Text>
          </Text>

          <Popover withArrow shadow="md" width="min(400px, calc(100vw - 32px))">
            <Popover.Target>
              <UnstyledButton className="blue-link" fz="sm" fw={500}>
                How do I upload a text-only syllabus?
              </UnstyledButton>
            </Popover.Target>
            <Popover.Dropdown>
              <Text size="sm">
                Go to the Canvas syllabus page, open the print dialog (ctrl+P / cmd+P), and select
                "Save as PDF" as the printer.
              </Text>
            </Popover.Dropdown>
          </Popover>
        </Group>

        {form.values.file ? (
          <Paper withBorder p="md" radius="md">
            <Group justify="space-between" wrap="nowrap">
              <Group gap="sm" wrap="nowrap">
                <FileIcon size={24} />

                <Box>
                  <Text size="sm" fw={500} lineClamp={1}>
                    {form.values.file.name}
                  </Text>

                  <Text size="xs" c="dimmed">
                    {(form.values.file.size / 1024 / 1024).toFixed(2)} MB
                  </Text>
                </Box>
              </Group>

              <Button
                variant="subtle"
                color="red"
                size="xs"
                aria-label="Remove selected file"
                onClick={() => {
                  form.setFieldValue("file", null);
                  form.clearFieldError("file");
                }}
              >
                <XIcon size={16} />
              </Button>
            </Group>
          </Paper>
        ) : (
          <Paper
            {...getRootProps()}
            withBorder
            p="xl"
            radius="md"
            ta="center"
            className="syllabus-dropzone"
            bg={isDragActive ? "var(--mantine-color-blue-light)" : undefined}
          >
            <input {...getInputProps()} />

            <UploadSimpleIcon size={50} style={{ marginBottom: 8 }} />

            <Text size="sm" fw={500}>
              {isDragActive
                ? "Drop your syllabus here"
                : isMobile
                  ? "Tap to select your syllabus"
                  : "Drag and drop your syllabus here, or click to browse"}
            </Text>

            <Text size="xs" c="dimmed" mt={6}>
              PDF files only, up to 10 MB
            </Text>
          </Paper>
        )}

        {form.errors.file && (
          <Text c="red" size="xs" mt={5}>
            {form.errors.file}
          </Text>
        )}
      </Box>

      <Group justify="flex-end" mt="md" fz={14}>
        <Button type="submit" loading={submitSyllabusMutation.isPending}>
          Submit
        </Button>
      </Group>
    </Box>
  );
};

export default SyllabusUpload;
