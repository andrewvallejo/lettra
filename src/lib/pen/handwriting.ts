let context: CanvasRenderingContext2D | null;

/** How wide some handwriting is, for each pixel of its size. */
export const penWidth = (text: string) => {
	context ??= document.createElement('canvas').getContext('2d');
	if (!context) return 0;
	context.font = `100px 'Nothing You Could Do', cursive`;
	return context.measureText(text).width / 100;
};
