import { render, screen } from '@testing-library/angular';
import { NoticeComponent } from './notice.component';

describe('NoticeComponent', () => {
  it('renders projected body inside a note', async () => {
    await render(`<ds-notice>Texto de apoyo</ds-notice>`, { imports: [NoticeComponent] });
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent('Texto de apoyo');
  });

  it('defaults to the info tone', async () => {
    await render(`<ds-notice>Info</ds-notice>`, { imports: [NoticeComponent] });
    expect(screen.getByTestId('ds-notice')).toHaveClass('notice--info');
  });

  it('applies the warning tone', async () => {
    await render(`<ds-notice tone="warning">Aviso</ds-notice>`, { imports: [NoticeComponent] });
    expect(screen.getByTestId('ds-notice')).toHaveClass('notice--warning');
  });

  it('shows the heading only when given', async () => {
    await render(`<ds-notice heading="Importante">Cuerpo</ds-notice>`, { imports: [NoticeComponent] });
    expect(screen.getByTestId('ds-notice-heading')).toHaveTextContent('Importante');
  });

  it('omits the heading when not given', async () => {
    await render(`<ds-notice>Cuerpo</ds-notice>`, { imports: [NoticeComponent] });
    expect(screen.queryByTestId('ds-notice-heading')).toBeNull();
  });

  it('hides the icon from assistive technology', async () => {
    const { container } = await render(`<ds-notice>Cuerpo</ds-notice>`, { imports: [NoticeComponent] });
    expect(container.querySelector('lucide-angular')).toHaveAttribute('aria-hidden', 'true');
  });

  it('projects rich content next to the heading', async () => {
    await render(`<ds-notice heading="Title"><a href="/help">Help</a></ds-notice>`, { imports: [NoticeComponent] });
    expect(screen.getByRole('note')).toContainElement(screen.getByRole('link', { name: 'Help' }));
  });

  it('keeps the heading out of the icon and the body in the note', async () => {
    await render(`<ds-notice tone="warning" heading="Limit">Body</ds-notice>`, { imports: [NoticeComponent] });
    const note = screen.getByRole('note');
    expect(note).toContainElement(screen.getByTestId('ds-notice-heading'));
    expect(note).toHaveTextContent('Body');
  });

  it('does not expose the icon as an image', async () => {
    await render(`<ds-notice tone="warning">Body</ds-notice>`, { imports: [NoticeComponent] });
    expect(screen.queryByRole('img')).toBeNull();
  });
});
