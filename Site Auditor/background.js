chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "GET_HEADERS") {
    fetch(request.url, { method: "HEAD" })
      .then(res => {
        const size = res.headers.get("content-length");
        sendResponse({ size: size ? parseInt(size) : null });
      })
      .catch(() => sendResponse({ size: null }));
    return true;
  }
});