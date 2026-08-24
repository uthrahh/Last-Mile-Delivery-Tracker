import { EmptyState, PageContainer, PageHeader } from "../components/ui";

export function PlaceholderPage({ title, description }: { title: string; description?: string }) {
  return (
    <PageContainer>
      <PageHeader title={title} description={description} />
      <EmptyState
        title="Coming soon"
        description="This screen isn't built yet — the navigation and layout around it are ready for it."
      />
    </PageContainer>
  );
}
