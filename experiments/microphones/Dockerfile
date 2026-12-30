FROM mcr.microsoft.com/playwright/python:v1.56.0-noble
RUN pip install --no-cache-dir playwright==1.56.0
WORKDIR /probe
COPY index.html *.mjs smoke.py ./
USER pwuser
CMD ["python", "smoke.py"]
