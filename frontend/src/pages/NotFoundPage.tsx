import { Button, ErrorState, PageContainer } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "../router/Router";
import { paths, roleHome } from "../router/routes";

export function NotFoundPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <PageContainer>
      <ErrorState
        title="Page not found"
        description="The page you're looking for doesn't exist or may have moved."
        action={
          <Button variant="secondary" onClick={() => navigate(user ? roleHome[user.role] : paths.login)}>
            {user ? "Back to your overview" : "Back to sign in"}
          </Button>
        }
      />
    </PageContainer>
  );
}
