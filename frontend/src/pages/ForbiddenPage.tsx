import { Button, ErrorState, PageContainer } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "../router/Router";
import { roleHome } from "../router/routes";

export function ForbiddenPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <PageContainer>
      <ErrorState
        title="You don't have access to this page"
        description="This area isn't available for your account type."
        action={
          user ? (
            <Button variant="secondary" onClick={() => navigate(roleHome[user.role])}>
              Back to your overview
            </Button>
          ) : undefined
        }
      />
    </PageContainer>
  );
}
