import SyllabusStationLogoFull from "@/assets/SyllabusStation-full-rounded.png";
import SyllabusStationLogo from "@/assets/SyllabusStation-logo-rounded.png";
import SearchBar, { SearchBarHandle } from "@/components/SearchBar";
import { useAuth } from "@/contexts/AuthContext";
import { Box, Button, Container, Group, List, Modal } from "@mantine/core";
import { useDisclosure, useMediaQuery } from "@mantine/hooks";
import { useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { formatCourseCodeForURL } from "~/textFormatting";
import SyllabusUpload from "./SyllabusUpload";

export interface WrapperProps {
  children: React.ReactNode;
}

const Wrapper = ({ children }: WrapperProps) => {
  const [opened, { open, close }] = useDisclosure(false);
  const { isAuthenticated, isBanned, isAdmin } = useAuth();
  const searchBarRef = useRef<SearchBarHandle>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useMediaQuery("(max-width: 767px)");

  useEffect(() => {
    if (location.pathname === "/") {
      searchBarRef.current?.clear();
    }
  }, [location.pathname]);

  return (
    <>
      <Modal
        opened={opened}
        onClose={close}
        withCloseButton={true}
        title="Upload Syllabus"
        centered
        size={isMobile ? "100%" : "60vw"}
      >
        <SyllabusUpload onClose={close} />
      </Modal>

      <Container
        strategy="grid"
        size={850}
        mih="100dvh"
        style={{ gridTemplateRows: "auto minmax(300px, 1fr) auto" }}
      >
        <Box component="header" data-breakout bg="var(--cwrublue)" p="md">
          <Group data-container c="white" display="flex" justify="center">
            <Box className="lineUpLogo" style={{ flexShrink: 0 }}>
              <Link
                to="/"
                style={{ display: "flex", alignItems: "center" }}
                onClick={() => searchBarRef.current?.clear()}
              >
                <Box
                  component="img"
                  src={SyllabusStationLogoFull}
                  alt="Syllabus Station Logo"
                  h={50}
                  mb={4}
                  mr={4}
                  visibleFrom="sm"
                />
                <Box
                  component="img"
                  src={SyllabusStationLogo}
                  alt="Syllabus Station Logo"
                  h={40}
                  w={40}
                  hiddenFrom="sm"
                />
              </Link>
            </Box>
            <SearchBar
              placeholder="Search for a course..."
              disabled={isBanned}
              onSubmit={(course) => {
                void navigate(`/course/${formatCourseCodeForURL(course.catalogCode)}`);
              }}
              ref={searchBarRef}
            />
            <Button
              fz={14}
              bg="var(--cwrutrueblue)"
              flex="0 0 auto"
              disabled={isBanned}
              onClick={() => {
                if (isAuthenticated) {
                  open();
                } else {
                  window.open(
                    `/login?returnTo=${encodeURIComponent(location.pathname)}`,
                    "_parent",
                  );
                }
              }}
            >
              Upload{!isMobile && " Syllabus"}
            </Button>
          </Group>
        </Box>

        {children}

        <Box component="footer" data-breakout bg="var(--cwrugray)" p="md">
          <Group data-container justify="center" display="flex">
            <Box flex={1}>
              <List listStyleType="none" spacing="0.5em" styles={{ item: { lineHeight: 1 } }}>
                {isAuthenticated && (
                  <List.Item>
                    <a href="mailto:syllabus@case.edu?subject=Syllabus Station">Email</a>
                  </List.Item>
                )}
                <List.Item>
                  <Link to="https://github.com/rhyderswen/syllabus-station" target="_blank">
                    GitHub
                  </Link>
                </List.Item>
                <List.Item>
                  {isAuthenticated ? (
                    <Link to="/logout" target="_parent">
                      Log Out
                      {isAdmin && " (Admin)"}
                    </Link>
                  ) : (
                    <Link
                      to={`/login?returnTo=${encodeURIComponent(location.pathname)}`}
                      target="_parent"
                    >
                      Log In
                    </Link>
                  )}
                </List.Item>
              </List>
            </Box>
            <Box flex={2} lh={1}>
              <i>*Disclaimer</i>: Syllabi and class content are subject to change at the discretion
              of the instructor. Do not assume information from a syllabus linked here is 100%
              accurate to a course's content.
            </Box>
          </Group>
        </Box>
      </Container>
    </>
  );
};

export default Wrapper;
