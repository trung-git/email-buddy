export const POST = async (req: Request) => {
  const res = await req.json();
  console.log(res);

  setTimeout(() => {
    console.log("Initial sync started");
    // Simulate initial sync work here
    setTimeout(() => {
      console.log("Initial sync completed");
    }, 5000); // Simulate 5 seconds of work
  }, 0);

  return new Response("received", { status: 200 });
};
