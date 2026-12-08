var posts=["2026/10/22/hello-world/","2026/11/04/suctf-2025-su-checkin/","2026/10/23/vespera/","2026/12/08/known-phi-greatwall-2022-crypto/"];function toRandomPost(){
    pjax.loadUrl('/'+posts[Math.floor(Math.random() * posts.length)]);
  };