import { fireEvent, render, screen } from '@testing-library/react';
import { SignaturePad } from './signature-pad';

function fakeContext() {
  return {
    scale: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn(),
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
    strokeStyle: '',
  };
}

// jsdom has no PointerEvent; a MouseEvent carries the coordinates.
if (typeof window.PointerEvent === 'undefined')
  Object.assign(window, { PointerEvent: MouseEvent });

describe('SignaturePad', () => {
  let context: ReturnType<typeof fakeContext> | null;

  beforeEach(() => {
    context = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => context as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,iVBORw0KGgo',
    );
    vi.spyOn(
      HTMLCanvasElement.prototype,
      'getBoundingClientRect',
    ).mockReturnValue({ left: 10, top: 20 } as DOMRect);
  });
  afterEach(() => vi.restoreAllMocks());

  function setup() {
    const onChange = vi.fn();
    render(
      <SignaturePad
        label="Semnătura"
        clearLabel="Șterge"
        onChange={onChange}
      />,
    );
    return {
      onChange,
      pad: screen.getByRole('img', { name: 'Semnătura' }),
      clear: screen.getByRole('button', {
        name: 'Șterge',
      }) as HTMLButtonElement,
    };
  }

  it('draws a stroke and hands out the PNG', () => {
    const { onChange, pad, clear } = setup();
    expect(context?.scale).toHaveBeenCalled();
    expect(clear.disabled).toBe(true);

    // Moving without pressing draws nothing; lifting without a stroke too.
    fireEvent.pointerMove(pad, { clientX: 50, clientY: 50 });
    fireEvent.pointerUp(pad);
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(pad, { clientX: 30, clientY: 40 });
    expect(context?.moveTo).toHaveBeenCalledWith(20, 20);
    fireEvent.pointerMove(pad, { clientX: 60, clientY: 70 });
    expect(context?.lineTo).toHaveBeenLastCalledWith(50, 50);
    fireEvent.pointerUp(pad);
    expect(onChange).toHaveBeenLastCalledWith(
      'data:image/png;base64,iVBORw0KGgo',
    );
    expect(clear.disabled).toBe(false);

    fireEvent.click(clear);
    expect(context?.clearRect).toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('does nothing where the browser cannot draw', () => {
    context = null;
    const { onChange, pad } = setup();
    fireEvent.pointerDown(pad, { clientX: 30, clientY: 40 });
    fireEvent.pointerMove(pad, { clientX: 60, clientY: 70 });
    fireEvent.pointerUp(pad);
    expect(onChange).not.toHaveBeenCalled();
  });
});
