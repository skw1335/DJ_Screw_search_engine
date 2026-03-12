1. React / Tsx Frontend
2. Node Backend 
3. Postgres DB

Description:

  We want a search engine bar and an embedded music player on the front end. 
      -We can worry about some graphics and visuals later

  We are gonna just run this locally so should use a local postgres instance 

  Mission Goal:

  1) Front End
  
    Search Engine for all 349 DJ Screw Grey Tapes:
    - There's a lot of songs distributed over 349 double sided albums
    - A lot of repeats, multiple mixes of the same song
    - The user should be able to type in the name of a song and find and listen to it in the embedded music player
        - Should display EVERY version of that song with a music player so the user can hear it. 

  2) Back End

    locally hosted DB with all 349 grey tapes 
      - 1 DB with properties of each song, 
          Artist, Year, Title, Tape (What # tape it is on), has both a primary key and metadata pointing to song physically sitting on the hard drive of my local machine


    some type of service file that runs a search engine algorithm, matching user input with the data stored in the DB



  Workflow:

    - we are going to start just building the database using typeORM with the following fields


      - uid (Primary Key) (int)
      - Title (Title of the song ON THE GREY TAPE. ) (Str)
      - Year (Year the tape came out, not the year the song came out) (Int)
      - Artist (Of the original song, ) (Str)
      - Album (Name of the Grey Tape) (Str)
      - Original song name (If the song name != to the name on the grey tape) (Str, Optional)
      - File Path (File Path for local storage, allowing the front end to access the actual audio file in memory)
      - Notes (Optional Field):
            - Basically alternate titles given to the song to help the search engine algorthim. Some examples are misspellings/Slang
                - If the song is called 'Tonite', We can put 'Tonight' here in notes

     The Artist and Original song name should provide enough information for the user to find the original song. 

  
